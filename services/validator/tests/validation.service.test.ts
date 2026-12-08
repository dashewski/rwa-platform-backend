/**
 * Unit tests for ValidationService.
 *
 * Scope: the service layer only. The record repository and the outbox publisher
 * are fakes, and the rwa/loyalty Eden clients are fake envelopes over
 * { data, error }, so these tests need no database, no broker and no network.
 * Run with `bun test` from services/validator.
 *
 * The Ethereum signing itself is real: ValidationService holds a Wallet built
 * from a fixed test key, so every part of the round-trip (hash -> signMessage ->
 * recover) is exercised against the same ethers primitives the contract uses.
 */
import { beforeEach, describe, expect, mock, test } from 'bun:test';
import mongoose from 'mongoose';
import { Wallet, solidityPackedKeccak256, getAddress, getBytes, verifyMessage } from 'ethers';
import { ValidationService } from '../src/services/validation.service';
import type { ValidationRecordRepository } from '../src/repositories/validationRecord.repository';
import { LOCAL_DEPLOYMENT_ADDRESSES } from '../../../tests/utils/localAddresses';
import {
  createFakeLoyaltyClient,
  createFakeOutboxPublisher,
  createFakeRwaClient,
  createFakeValidationRecordRepository,
  edenError,
  edenOk,
  type FakeLoyaltyClient,
  type FakeOutboxPublisher,
  type FakeRwaClient,
  type FakeValidationRecordRepository,
} from './fakes';

const CHAIN_ID = '97';
const FACTORY_ADDRESS = LOCAL_DEPLOYMENT_ADDRESSES.Factory;
const TREASURY_ADDRESS = LOCAL_DEPLOYMENT_ADDRESSES.ReferralTreasury;
const OWNER_ID = 'owner-1';
const OWNER_TYPE = 'business';
const BUSINESS_ID = 'business-1';
const POOL_ID = 'pool-1';
const BALANCE_ROW_ID = 'balance-row-1';
const OWNER_WALLET = '0x70997970c51812dc3a010c7d01b50e0d17dc79c8';
const DEPLOYER_WALLET = '0x3c44cdddb6a900fa2b585dd299e03d12fa4293bc';
const RWA_ADDRESS = LOCAL_DEPLOYMENT_ADDRESSES.HoldToken;
const HOLD_TOKEN = LOCAL_DEPLOYMENT_ADDRESSES.HoldToken;
const CREATE_RWA_FEE = '1000000000000000';
const TASK_AMOUNT = '500';

const VALIDATOR_PRIVATE_KEY = '0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d';
const validatorWallet = new Wallet(VALIDATOR_PRIVATE_KEY);
const VALIDATOR_ADDRESS = validatorWallet.address;

const NETWORKS = [{ chainId: CHAIN_ID, factoryAddress: FACTORY_ADDRESS }];
const TREASURIES = [{ chainId: CHAIN_ID, referralTreasuryAddress: TREASURY_ADDRESS }];

/** Every task in these tests expires in an hour — a hardcoded epoch would age out. */
const EXPIRED = Math.floor(Date.now() / 1000) + 3600;

const BUSINESS = {
  id: BUSINESS_ID,
  chainId: CHAIN_ID,
  ownerId: OWNER_ID,
  ownerType: OWNER_TYPE,
  approvalSignaturesTaskId: 'task-1',
  ownerWallet: OWNER_WALLET,
  deployerWallet: DEPLOYER_WALLET,
  deployFeeToken: HOLD_TOKEN,
  createRWAFee: CREATE_RWA_FEE,
};

const POOL = {
  id: POOL_ID,
  chainId: CHAIN_ID,
  ownerId: OWNER_ID,
  ownerType: 'company',
  approvalSignaturesTaskId: 'task-2',
  deployerWallet: DEPLOYER_WALLET,
  holdToken: HOLD_TOKEN,
  createPoolFeeRatio: '1000',
  rwaAddress: RWA_ADDRESS,
  expectedHoldAmount: '1000',
  expectedRwaAmount: '2000',
  priceImpactPercent: '5',
  rewardPercent: '10',
  entryPeriodStart: 1_700_000_000,
  entryPeriodExpired: 1_700_086_400,
  completionPeriodExpired: 1_700_172_800,
  entryFeePercent: '100',
  exitFeePercent: '100',
  fixedSell: true,
  allowEntryBurn: false,
  awaitCompletionExpired: true,
  floatingOutTranchesTimestamps: false,
  outgoingTranches: [{ amount: '100', timestamp: 1_700_000_100, executedAmount: '0' }],
  incomingTranches: [{ amount: '200', expiredAt: 1_700_000_200, returnedAmount: '0' }],
};

const BALANCE = {
  _id: BALANCE_ROW_ID,
  referrerWallet: OWNER_WALLET,
  referrerId: 'referrer-1',
  chainId: CHAIN_ID,
  tokenAddress: HOLD_TOKEN,
  totalRewardAmount: '1000',
  totalWithdrawnAmount: '0',
  approvalSignaturesTaskId: 'task-3',
  approvalSignaturesTaskExpired: 1_700_000_000,
  taskAmount: TASK_AMOUNT,
};

/**
 * Recomputes the preimage exactly as the contract does.
 *
 * The service signs the *inner* hash (keccak256(abi.encodePacked(...))), and
 * ethers' signMessage applies the EIP-191 prefix itself — that is the backend
 * half of MessageHashUtils.toEthSignedMessageHash. The helper below is only used
 * where a test needs the full on-chain value.
 */

describe('ValidationService (unit, fake repositories and clients)', () => {
  let records: FakeValidationRecordRepository;
  let outbox: FakeOutboxPublisher;
  let rwaClient: FakeRwaClient;
  let loyaltyClient: FakeLoyaltyClient;
  let service: ValidationService;
  let commitInbox: ReturnType<typeof mock<() => Promise<void>>>;

  beforeEach(() => {
    records = createFakeValidationRecordRepository();
    outbox = createFakeOutboxPublisher();
    rwaClient = createFakeRwaClient();
    loyaltyClient = createFakeLoyaltyClient();
    commitInbox = mock(async (): Promise<void> => undefined);

    (mongoose.connection as unknown as { transaction: unknown }).transaction = async <T>(
      fn: () => Promise<T>,
    ): Promise<T> => fn();

    service = new ValidationService(
      records as unknown as ValidationRecordRepository,
      outbox as never,
      rwaClient as never,
      loyaltyClient as never,
      NETWORKS,
      TREASURIES,
      VALIDATOR_PRIVATE_KEY,
    );
  });

  test('exposes the wallet address derived from the configured private key', () => {
    expect(service.getValidatorAddress()).toBe(VALIDATOR_ADDRESS);
  });

  /* ------------------------------------------------------- DEPLOY_BUSINESS */

  describe('DEPLOY_BUSINESS', () => {
    const task = { taskId: 'task-1', method: 'DEPLOY_BUSINESS', target: BUSINESS_ID, expired: EXPIRED };

    test('reads the entity, signs the deployRWA preimage and queues one `response`', async () => {
      rwaClient.getBusiness.post.mockImplementation(async () => edenOk(BUSINESS));

      await service.validate(task, commitInbox);

      expect(rwaClient.getBusiness.post).toHaveBeenCalledWith({ id: BUSINESS_ID });

      const expectedInnerHash = solidityPackedKeccak256(
        ['uint256', 'address', 'address', 'string', 'address', 'uint256', 'string', 'string', 'string', 'address', 'uint256'],
        [
          BigInt(CHAIN_ID),
          getAddress(FACTORY_ADDRESS),
          getAddress(DEPLOYER_WALLET),
          'deployRWA',
          getAddress(HOLD_TOKEN),
          BigInt(CREATE_RWA_FEE),
          BUSINESS_ID,
          OWNER_ID,
          OWNER_TYPE,
          getAddress(OWNER_WALLET),
          BigInt(task.expired),
        ],
      );

      const { hash, signature } = outbox.publish.mock.calls[0][2] as { hash: string; signature: string };
      // The service signs the *inner* hash (the rwa side of the wrapper is gone);
      // this is the exact value the contract rebuilds from abi.encodePacked.
      expect(hash).toBe(expectedInnerHash);

      // The signature really is this validator's over that hash — signMessage adds
      // the EIP-191 prefix, which is the same wrapper the contract applies.
      expect(verifyMessage(getBytes(hash), signature)).toBe(VALIDATOR_ADDRESS);
    });

    test('publishes `response` with messageId `${taskId}:${validator}` and commits the inbox once', async () => {
      rwaClient.getBusiness.post.mockImplementation(async () => edenOk(BUSINESS));

      await service.validate(task, commitInbox);

      expect(outbox.publish).toHaveBeenCalledTimes(1);
      const [exchange, routingKey, payload, messageId] = outbox.publish.mock.calls[0] as [string, string, any, string];
      expect(exchange).toBe('validate.exchange');
      expect(routingKey).toBe('response');
      expect(messageId).toBe(`task-1:${VALIDATOR_ADDRESS}`);
      expect(payload).toMatchObject({ taskId: 'task-1', validator: VALIDATOR_ADDRESS });

      expect(records.store).toHaveLength(1);
      expect(records.store[0]).toMatchObject({
        taskId: 'task-1',
        method: 'DEPLOY_BUSINESS',
        target: BUSINESS_ID,
        validator: VALIDATOR_ADDRESS,
      });
      expect(commitInbox).toHaveBeenCalledTimes(1);
    });

    test('rejects with TASK_NOT_CURRENT when rwa holds a different taskId', async () => {
      rwaClient.getBusiness.post.mockImplementation(async () => edenOk({ ...BUSINESS, approvalSignaturesTaskId: 'other' }));

      await expect(service.validate(task, commitInbox)).rejects.toMatchObject({
        statusCode: 409,
        code: 'TASK_NOT_CURRENT',
      });

      expect(outbox.publish).toHaveBeenCalledTimes(0);
      expect(commitInbox).toHaveBeenCalledTimes(0);
    });

    test('rejects with INTENT_INCOMPLETE when a preimage field is empty on the entity', async () => {
      rwaClient.getBusiness.post.mockImplementation(async () => edenOk({ ...BUSINESS, deployerWallet: undefined }));

      await expect(service.validate(task, commitInbox)).rejects.toMatchObject({
        statusCode: 422,
        code: 'INTENT_INCOMPLETE',
      });

      expect(outbox.publish).toHaveBeenCalledTimes(0);
    });

    test('propagates an rwa client error instead of signing anything', async () => {
      rwaClient.getBusiness.post.mockImplementation(async () => edenError(404, 'NOT_FOUND', 'no business'));

      await expect(service.validate(task, commitInbox)).rejects.toMatchObject({ status: 404 });

      expect(outbox.publish).toHaveBeenCalledTimes(0);
      expect(commitInbox).toHaveBeenCalledTimes(0);
    });
  });

  /* ----------------------------------------------------------- DEPLOY_POOL */

  describe('DEPLOY_POOL', () => {
    const task = { taskId: 'task-2', method: 'DEPLOY_POOL', target: POOL_ID, expired: EXPIRED };

    test('signs the deployPool preimage with the 25 slots of Factory.deployPool', async () => {
      rwaClient.getPool.post.mockImplementation(async () => edenOk(POOL));

      await service.validate(task, commitInbox);

      const expectedInnerHash = solidityPackedKeccak256(
        [
          'uint256', 'address', 'address', 'string', 'address', 'uint256', 'string', 'address',
          'uint256', 'uint256', 'uint256', 'uint256', 'uint256', 'uint256', 'uint256', 'uint256',
          'uint256', 'bool', 'bool', 'bool', 'bool',
          'uint256[]', 'uint256[]', 'uint256[]', 'uint256[]', 'uint256',
        ],
        [
          BigInt(CHAIN_ID),
          getAddress(FACTORY_ADDRESS),
          getAddress(DEPLOYER_WALLET),
          'deployPool',
          getAddress(HOLD_TOKEN),
          BigInt('1000'),
          POOL_ID,
          getAddress(RWA_ADDRESS),
          BigInt('1000'),
          BigInt('2000'),
          BigInt('5'),
          BigInt('10'),
          BigInt('1700000000'),
          BigInt('1700086400'),
          BigInt('1700172800'),
          BigInt('100'),
          BigInt('100'),
          true,
          false,
          true,
          false,
          [BigInt('100')],
          [BigInt('1700000100')],
          [BigInt('200')],
          [BigInt('1700000200')],
          BigInt(task.expired),
        ],
      );

      const { hash } = outbox.publish.mock.calls[0][2] as { hash: string };
      expect(hash).toBe(expectedInnerHash);
    });

    test('rejects with TASK_NOT_CURRENT when the pool holds a different taskId', async () => {
      rwaClient.getPool.post.mockImplementation(async () => edenOk({ ...POOL, approvalSignaturesTaskId: 'other' }));

      await expect(service.validate(task, commitInbox)).rejects.toMatchObject({ code: 'TASK_NOT_CURRENT' });
    });
  });

  /* ------------------------------------------------------ REFERRER_WITHDRAW */

  describe('REFERRER_WITHDRAW', () => {
    const task = { taskId: 'task-3', method: 'REFERRER_WITHDRAW', target: BALANCE_ROW_ID, expired: EXPIRED };

    test('signs the withdraw preimage from the frozen taskAmount, not the request', async () => {
      loyaltyClient.getReferrerBalances.post.mockImplementation(async () => edenOk([BALANCE]));

      await service.validate(task, commitInbox);

      expect(loyaltyClient.getReferrerBalances.post).toHaveBeenCalledWith({ filter: { _id: BALANCE_ROW_ID } });

      const expectedInnerHash = solidityPackedKeccak256(
        ['uint256', 'address', 'address', 'string', 'address', 'uint256', 'uint256'],
        [
          BigInt(CHAIN_ID),
          getAddress(TREASURY_ADDRESS),
          getAddress(OWNER_WALLET),
          'withdraw',
          getAddress(HOLD_TOKEN),
          BigInt(TASK_AMOUNT),
          BigInt(task.expired),
        ],
      );

      const { hash } = outbox.publish.mock.calls[0][2] as { hash: string };
      expect(hash).toBe(expectedInnerHash);
    });

    test('rejects with TASK_NOT_CURRENT when the row holds a different taskId', async () => {
      loyaltyClient.getReferrerBalances.post.mockImplementation(async () =>
        edenOk([{ ...BALANCE, approvalSignaturesTaskId: 'other' }]),
      );

      await expect(service.validate(task, commitInbox)).rejects.toMatchObject({ code: 'TASK_NOT_CURRENT' });
    });

    test('rejects with INTENT_INCOMPLETE when the amount was not frozen with the task', async () => {
      loyaltyClient.getReferrerBalances.post.mockImplementation(async () => edenOk([{ ...BALANCE, taskAmount: undefined }]));

      await expect(service.validate(task, commitInbox)).rejects.toMatchObject({
        statusCode: 422,
        code: 'INTENT_INCOMPLETE',
      });
    });

    test('rejects with NOT_FOUND when no balance row holds the task', async () => {
      loyaltyClient.getReferrerBalances.post.mockImplementation(async () => edenOk([]));

      await expect(service.validate(task, commitInbox)).rejects.toMatchObject({
        statusCode: 404,
        code: 'NOT_FOUND',
      });
    });
  });

  /* ------------------------------------------------------------- guards */

  test('an expired task is rejected with 410 EXPIRED before anything is read', async () => {
    const task = { taskId: 'task-1', method: 'DEPLOY_BUSINESS', target: BUSINESS_ID, expired: Math.floor(Date.now() / 1000) - 60 };

    await expect(service.validate(task, commitInbox)).rejects.toMatchObject({ statusCode: 410, code: 'EXPIRED' });

    expect(rwaClient.getBusiness.post).toHaveBeenCalledTimes(0);
    expect(commitInbox).toHaveBeenCalledTimes(0);
  });

  test('an unknown method is rejected with 400 UNSUPPORTED_METHOD', async () => {
    const task = { taskId: 'task-1', method: 'SOMETHING_ELSE', target: BUSINESS_ID, expired: Math.floor(Date.now() / 1000) + 60 };

    await expect(service.validate(task, commitInbox)).rejects.toMatchObject({
      statusCode: 400,
      code: 'UNSUPPORTED_METHOD',
    });

    expect(outbox.publish).toHaveBeenCalledTimes(0);
  });

  test('a chain without a factory config is rejected with 404 NOT_FOUND', async () => {
    const task = { taskId: 'task-1', method: 'DEPLOY_BUSINESS', target: BUSINESS_ID, expired: EXPIRED };
    rwaClient.getBusiness.post.mockImplementation(async () => edenOk({ ...BUSINESS, chainId: '56' }));

    await expect(service.validate(task, commitInbox)).rejects.toMatchObject({
      statusCode: 404,
      code: 'NOT_FOUND',
    });
  });

  test('a failing outbox publish propagates and never commits the inbox', async () => {
    const task = { taskId: 'task-1', method: 'DEPLOY_BUSINESS', target: BUSINESS_ID, expired: EXPIRED };
    rwaClient.getBusiness.post.mockImplementation(async () => edenOk(BUSINESS));
    const outboxError = new Error('exchange is not registered');
    outbox.publish.mockImplementationOnce(async () => {
      throw outboxError;
    });

    await expect(service.validate(task, commitInbox)).rejects.toBe(outboxError);

    expect(commitInbox).toHaveBeenCalledTimes(0);
  });
});
