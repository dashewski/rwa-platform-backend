/**
 * Scenario: rwa/loyalty → validators-pool → validator-1..3 over `validate.exchange`.
 *
 * Full round-trip of the new signing protocol:
 *   publisher outbox key `create` → pool inbox `createTask` (upsert by taskId,
 *   republishes `task` in the same transaction) → direct exchange copies the task
 *   into every validator queue → each validator reads the entity over HTTP, builds
 *   the preimage, signs and queues a `response` → pool inbox `addSignature`
 *   deduplicates by `${taskId}:${validator}` and counts signatures until the task
 *   is completed.
 *
 * Real: ValidationTasksService, ValidatorValidationService (real ethers wallets),
 * both inbox daemons, both outbox services, repositories, broker, Mongo.
 *
 * Run:
 *   bun --env-file=infrastructure/docker/.env test --timeout=180000 \
 *     tests/rabbitmq/scenarios/validation.scenario.test.ts
 */
import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { connect } from 'amqplib';
import type { ChannelModel, ConfirmChannel } from 'amqplib';
import { Wallet } from 'ethers';
import mongoose from 'mongoose';
import {
  RABBIT_URI,
  ScopedClient,
  connectMongo,
  createInboxService,
  deleteScopedTopology,
  inboxModel,
  dropMongo,
  scenarioPrefix,
  waitFor,
} from './harness';
import { OutboxPublisherService } from '@shared/outbox-publisher/src/services/outboxPublisher.service';
import { OutboxPublisherMessageRepository } from '@shared/outbox-publisher/src/repositories/outboxPublisherMessage.repository';
import { OutboxPublisherMessageEntity } from '@shared/outbox-publisher/src/models/entity/outboxPublisherMessage.entity';
import { ValidationTasksService } from '../../../services/validators-pool/src/services/validationTasks.service';
import { ValidationTaskRepository } from '../../../services/validators-pool/src/repositories/validationTask.repository';
import { ValidationSignatureRepository } from '../../../services/validators-pool/src/repositories/validationSignature.repository';
import { ValidationSignature } from '../../../services/validators-pool/src/models/entity/validationSignature.entity';
import { ValidationTask } from '../../../services/validators-pool/src/models/entity/validationTask.entity';
import { RabbitMQClient as ValidatorsPoolClient } from '../../../services/validators-pool/src/clients/rabbitmq.client';
import { InboxConsumerDaemon as ValidatorsPoolInbox } from '../../../services/validators-pool/src/daemons/inboxConsumer.daemon';
import { ValidationService } from '../../../services/validator/src/services/validation.service';
import { RabbitMQClient as ValidatorClient } from '../../../services/validator/src/clients/rabbitmq.client';
import { InboxConsumerDaemon as ValidatorInbox } from '../../../services/validator/src/daemons/inboxConsumer.daemon';
import { ValidationRecord } from '../../../services/validator/src/models/entity/validationRecord.entity';
import { ValidationRecordRepository } from '../../../services/validator/src/repositories/validationRecord.repository';
import { LOCAL_DEPLOYMENT_ADDRESSES } from '../../utils/localAddresses';

const PREFIX = scenarioPrefix('validation');
const EXCHANGE = 'validate.exchange';
const VALIDATOR_NAMES = ['validator-1', 'validator-2', 'validator-3'] as const;

const CHAIN_ID = '97';
const FACTORY_ADDRESS = LOCAL_DEPLOYMENT_ADDRESSES.Factory;
const OWNER_ID = new mongoose.Types.ObjectId().toString();
const OWNER_TYPE = 'business';
const BUSINESS_ID = new mongoose.Types.ObjectId().toString();
const OWNER_WALLET = '0x70997970c51812dc3a010c7d01b50e0d17dc79c8';
const DEPLOYER_WALLET = '0x3c44cdddb6a900fa2b585dd299e03d12fa4293bc';
const CREATE_RWA_FEE = '1000000000000000';
const DEPLOY_FEE_TOKEN = LOCAL_DEPLOYMENT_ADDRESSES.HoldToken;

describe('scenario: validators-pool ↔ validators', () => {
  const prefix = PREFIX;
  const poolTopology = new ValidatorsPoolClient('amqp://placeholder').getTopologyDefinition();
  const validatorTopologies = VALIDATOR_NAMES.map(
    (name) => new ValidatorClient('amqp://placeholder', name).getTopologyDefinition(),
  );

  const poolClient = new ScopedClient('validators-pool', prefix, poolTopology);
  const validatorClients = VALIDATOR_NAMES.map(
    (name, index) => new ScopedClient(name, prefix, validatorTopologies[index]),
  );

  const wallets = VALIDATOR_NAMES.map(() => Wallet.createRandom());

  let raw: { connection: ChannelModel; channel: ConfirmChannel };
  let poolService: ValidationTasksService;
  let poolOutbox: OutboxPublisherService<ValidatorsPoolClient>;
  let validatorServices: ValidationService[] = [];
  const daemons: Array<{ initialize(): Promise<void>; stop(): Promise<void> }> = [];

  let taskId = '';

  beforeAll(async () => {
    await connectMongo('rwa_scn_validation');
    // createIndexes, not init(): the scenarios reconnect to their own databases and
    // mongoose caches init() results across files, which would skip the unique indexes
    await OutboxPublisherMessageEntity.createIndexes();
    await ValidationSignature.createIndexes();
    await ValidationTask.createIndexes();
    await ValidationRecord.createIndexes();

    const connection = await connect(RABBIT_URI, { heartbeat: 5 });
    connection.on('error', () => undefined);
    const channel = await connection.createConfirmChannel();
    channel.on('error', () => undefined);
    raw = { connection, channel };

    await poolClient.initialize();
    for (const client of validatorClients) await client.initialize();

    poolOutbox = new OutboxPublisherService(
      poolClient as unknown as ValidatorsPoolClient,
      new OutboxPublisherMessageRepository(),
    );

    poolService = new ValidationTasksService(
      new ValidationTaskRepository(),
      new ValidationSignatureRepository(),
      poolOutbox,
    );

    // The entity the validators read over HTTP. Only the business method is driven
    // here, so one in-memory client is enough for three of them.
    const business = {
      id: BUSINESS_ID,
      chainId: CHAIN_ID,
      ownerId: OWNER_ID,
      ownerType: OWNER_TYPE,
      approvalSignaturesTaskId: '',
      deployerWallet: DEPLOYER_WALLET,
      deployFeeToken: DEPLOY_FEE_TOKEN,
      createRWAFee: CREATE_RWA_FEE,
      ownerWallet: OWNER_WALLET,
    };

    const rwaClient = {
      getBusiness: {
        post: async ({ id }: { id: string }) => ({
          data: { ...business, approvalSignaturesTaskId: taskId },
          error: undefined,
          status: 200,
        }),
      },
    };

    validatorServices = validatorClients.map(
      (client, index) =>
        new ValidationService(
          new ValidationRecordRepository(),
          new OutboxPublisherService(
            client as unknown as ValidatorClient,
            new OutboxPublisherMessageRepository(),
          ),
          rwaClient as never,
          { getReferrerBalances: { post: async () => ({ data: [], error: undefined, status: 200 }) } } as never,
          [{ chainId: CHAIN_ID, factoryAddress: FACTORY_ADDRESS }],
          [],
          wallets[index].privateKey,
        ),
    );

    daemons.push(
      new ValidatorsPoolInbox(poolClient as never, createInboxService('validators-pool'), poolService as never),
    );
    validatorClients.forEach((client, index) => {
      daemons.push(
        new ValidatorInbox(
          client as never,
          createInboxService(`validator-${index + 1}`),
          validatorServices[index] as never,
        ),
      );
    });

    for (const consumer of ['validators-pool', 'validator-1', 'validator-2', 'validator-3']) {
      await inboxModel(consumer).createIndexes();
    }

    for (const daemon of daemons) await daemon.initialize();
  });

  afterAll(async () => {
    for (const daemon of daemons) await daemon.stop();

    await deleteScopedTopology(prefix, poolTopology, raw.channel);
    for (const topology of validatorTopologies) {
      await deleteScopedTopology(prefix, topology, raw.channel);
    }

    await raw.connection.close().catch(() => undefined);
    await poolClient.disconnect();
    for (const client of validatorClients) await client.disconnect();
    await dropMongo();
  });

  test('a created task reaches every validator queue and each validator answers once', async () => {
    taskId = new mongoose.Types.ObjectId().toString();
    const expired = Math.floor(Date.now() / 1000) + 3_600;

    // The publisher side: rwa/loyalty push `create` through their own outbox. Its
    // payload is the whole task, the pool must not invent an id of its own.
    await poolClient.publish(
      EXCHANGE,
      'create',
      {
        taskId,
        method: 'DEPLOY_BUSINESS',
        target: BUSINESS_ID,
        ownerId: OWNER_ID,
        ownerType: OWNER_TYPE,
        requiredSignatures: 3,
        expired,
      },
      { messageId: taskId },
    );

    await waitFor(async () => (await ValidationTask.countDocuments({ _id: taskId })) === 1, 30_000);

    // `task` is republished by the pool in the same transaction as the row.
    await waitFor(
      async () =>
        (await OutboxPublisherMessageEntity.countDocuments({ exchange: EXCHANGE, routingKey: 'task' })) === 1,
      30_000,
    );
    await poolOutbox.processOutbox(EXCHANGE, false, 5, 10, 30);

    // three copies of one task → three responses, one per validator wallet
    await waitFor(
      async () =>
        (await OutboxPublisherMessageEntity.countDocuments({ exchange: EXCHANGE, routingKey: 'response' })) === 3,
      60_000,
    );

    const responses = await OutboxPublisherMessageEntity.find({ exchange: EXCHANGE, routingKey: 'response' }).lean();
    const validators = responses.map((row) => row.messageId.split(':')[1]).sort();

    expect(validators).toEqual(wallets.map((wallet) => wallet.address).sort());

    // the validator queues of the sandbox are drained: every validator consumed its copy
    for (const name of VALIDATOR_NAMES) {
      expect((await raw.channel.checkQueue(poolClient.queueName(`validate.requests.${name}`))).messageCount).toBe(0);
    }
  }, 120_000);

  test('the pool collects the responses and completes the task exactly once', async () => {
    await poolOutbox.processOutbox(EXCHANGE, false, 5, 10, 30);

    await waitFor(async () => (await ValidationSignature.countDocuments({ taskId })) === 3, 60_000);

    const stored = await poolService.getTask(taskId);
    expect(stored.completed).toBe(true);
    expect(stored.signatures).toHaveLength(3);

    const signatureRows = await new ValidationSignatureRepository().findByTaskId(taskId);
    expect(signatureRows).toHaveLength(3);
    expect(new Set(signatureRows.map((signature) => signature.validator)).size).toBe(3);

    // every applied response left an inbox marker: a redelivery cannot double-count
    for (const signature of signatureRows) {
      expect(await inboxModel('validators-pool').countDocuments({ messageId: `${taskId}:${signature.validator}` })).toBe(1);
    }
  }, 90_000);

  test('a redelivered response is a no-op: the inbox marker stops it before the service', async () => {
    const validator = wallets[0].address;
    const original = await OutboxPublisherMessageEntity.findOne({
      exchange: EXCHANGE,
      messageId: `${taskId}:${validator}`,
    }).lean();

    await validatorClients[0].publish(EXCHANGE, 'response', original?.payload, { messageId: `${taskId}:${validator}` });

    await waitFor(
      async () => (await raw.channel.checkQueue(poolClient.queueName('validate.responses'))).messageCount === 0,
      30_000,
    );
    await Bun.sleep(200);

    expect(await ValidationSignature.countDocuments({ taskId })).toBe(3);
  }, 60_000);

  test('a duplicate response from a validator is rejected by the unique index and parked, not applied', async () => {
    const duplicate = wallets[0].address;

    // the broker would add x-death itself; publish the count of a finished third cycle
    await validatorClients[1].publish(
      EXCHANGE,
      'response',
      { taskId, validator: duplicate, hash: '0xdeadbeef', signature: '0xdeadbeef' },
      {
        messageId: `${taskId}:${duplicate}:dup`,
        headers: { 'x-death': [{ queue: 'validate.responses.retry', reason: 'expired', count: 3 }] },
      } as never,
    );

    const parked = poolClient.queueName('validate.responses.parked');
    await waitFor(async () => (await raw.channel.checkQueue(parked)).messageCount === 1, 60_000);

    expect(await ValidationSignature.countDocuments({ taskId })).toBe(3);
    expect(await ValidationSignature.countDocuments({ taskId, validator: duplicate })).toBe(1);
    expect(await inboxModel('validators-pool').countDocuments({ messageId: `${taskId}:${duplicate}:dup` })).toBe(0);
  }, 120_000);

  test('a late `create` is accepted and dropped: no task row, no republish', async () => {
    const lateTaskId = new mongoose.Types.ObjectId().toString();
    const expired = Math.floor(Date.now() / 1000) - 60;

    await poolClient.publish(
      EXCHANGE,
      'create',
      {
        taskId: lateTaskId,
        method: 'DEPLOY_BUSINESS',
        target: BUSINESS_ID,
        ownerId: OWNER_ID,
        ownerType: OWNER_TYPE,
        requiredSignatures: 3,
        expired,
      },
      { messageId: lateTaskId },
    );

    await waitFor(
      async () =>
        (await inboxModel('validators-pool').countDocuments({ messageId: lateTaskId })) === 1,
      30_000,
    );

    expect(await ValidationTask.countDocuments({ _id: lateTaskId })).toBe(0);
    expect(
      await OutboxPublisherMessageEntity.countDocuments({ exchange: EXCHANGE, messageId: lateTaskId }),
    ).toBe(0);
  }, 60_000);
});
