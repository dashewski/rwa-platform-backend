/**
 * Component tests for the loyalty HTTP layer.
 *
 * The whole Elysia app is assembled in-process: the real controllers, the real
 * LoyaltyService and the real services/controllers plugins, with repositories
 * and the outbox publisher replaced by in-memory fakes. The repositories
 * and clients plugins are stand-ins that expose exactly the decorator names
 * src/plugins read. Requests go through app.handle() — no port is bound, no
 * broker and no database is involved. Run with `bun test` from services/loyalty.
 */
import { beforeEach, describe, expect, test } from 'bun:test';
import mongoose from 'mongoose';
import { Elysia } from 'elysia';
import { ErrorHandlerPlugin } from '@shared/errors/error-handler.plugin';
import { createServicesPlugin } from '../src/plugins/services.plugin';
import { createControllersPlugin } from '../src/plugins/controllers.plugin';
import type { RepositoriesPlugin } from '../src/plugins/repositories.plugin';
import type { ClientsPlugin } from '../src/plugins/clients.plugin';
import {
  createFakeProtocolFeesRepository,
  type FakeProtocolFeesRepository,
} from './fakes/protocolFees.repository.fake';
import { createFakeReferralRepository, type FakeReferralRepository } from './fakes/referral.repository.fake';
import {
  createFakeReferrerBalanceRepository,
  type FakeReferrerBalanceRepository,
} from './fakes/referrerBalance.repository.fake';
import {
  createFakeReferrerRewardRepository,
  type FakeReferrerRewardRepository,
} from './fakes/referrerReward.repository.fake';
import {
  createFakeReferrerWithdrawalRepository,
  type FakeReferrerWithdrawalRepository,
} from './fakes/referrerWithdrawal.repository.fake';
import { createFakeUserFeesRepository, type FakeUserFeesRepository } from './fakes/userFees.repository.fake';
import { LOCAL_DEPLOYMENT_ADDRESSES } from '../../../tests/utils/localAddresses';
import {
  createFakeOutboxPublisherMessageRepository,
  createFakeRabbitMQClient,
  type FakeOutboxPublisherMessageRepository,
} from './fakes/inbox-outbox.repositories.fake';

const CHAIN_ID = '97';
const UNSUPPORTED_CHAIN_ID = '56';
const REFERRAL_TREASURY_ADDRESS = LOCAL_DEPLOYMENT_ADDRESSES.ReferralTreasury;
const USER_WALLET = '0x1111111111111111111111111111111111111111';
const REFERRER_WALLET = '0x2222222222222222222222222222222222222222';
const TOKEN_ADDRESS = '0x3333333333333333333333333333333333333333';
const RWA_ADDRESS = '0x4444444444444444444444444444444444444444';
const POOL_ADDRESS = '0x5555555555555555555555555555555555555555';
const TRANSACTION_HASH = '0x' + 'ab'.repeat(32);
const REFERRAL_REWARD_BASIS_POINTS = 1000;

const SUPPORTED_NETWORKS = [{ chainId: CHAIN_ID, referralTreasuryAddress: REFERRAL_TREASURY_ADDRESS }];
const FEE_TOKEN_DECIMALS: Record<string, Record<string, number>> = {
  [CHAIN_ID]: { [TOKEN_ADDRESS]: 18 },
};

const WITHDRAW_TASK_BODY = {
  referrerWallet: REFERRER_WALLET,
  referrerId: 'referrer-1',
  chainId: CHAIN_ID,
  tokenAddress: TOKEN_ADDRESS,
  amount: '1000',
};

type FakeRepositories = {
  protocolFees: FakeProtocolFeesRepository;
  referrals: FakeReferralRepository;
  balances: FakeReferrerBalanceRepository;
  rewards: FakeReferrerRewardRepository;
  withdrawals: FakeReferrerWithdrawalRepository;
  userFees: FakeUserFeesRepository;
};

type FakeClients = {
  outbox: FakeOutboxPublisherMessageRepository;
  rabbit: ReturnType<typeof createFakeRabbitMQClient>;
};

function buildApp(repositories: FakeRepositories, clients: FakeClients) {
  // Stand-in for createRepositoriesPlugin: same decorator names, no mongoose connection.
  const repositoriesPlugin = new Elysia({ name: 'Repositories' })
    .decorate('protocolFeesRepository', repositories.protocolFees)
    .decorate('referralRepository', repositories.referrals)
    .decorate('referrerBalanceRepository', repositories.balances)
    .decorate('referrerRewardRepository', repositories.rewards)
    .decorate('referrerWithdrawalRepository', repositories.withdrawals)
    .decorate('userFeesRepository', repositories.userFees)
    .decorate('outboxPublisherMessageRepository', clients.outbox);

  // Stand-in for createClientsPlugin: same decorator names, no network.
  const clientsPlugin = new Elysia({ name: 'Clients' }).decorate('rabbitMQClient', clients.rabbit);

  const servicesPlugin = createServicesPlugin(
    repositoriesPlugin as unknown as RepositoriesPlugin,
    clientsPlugin as unknown as ClientsPlugin,
    REFERRAL_REWARD_BASIS_POINTS,
    FEE_TOKEN_DECIMALS,
    SUPPORTED_NETWORKS,
  );

  return new Elysia().onError(ErrorHandlerPlugin).use(createControllersPlugin(servicesPlugin));
}

type App = ReturnType<typeof buildApp>;

async function post(app: App, path: string, body: unknown) {
  const response = await app.handle(
    new Request(`http://localhost${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }),
  );

  return { status: response.status, body: (await response.json()) as any };
}

describe('loyalty HTTP layer (component, fake repositories and clients)', () => {
  let repositories: FakeRepositories;
  let clients: FakeClients;
  let app: App;

  beforeEach(() => {
    repositories = {
      protocolFees: createFakeProtocolFeesRepository(),
      referrals: createFakeReferralRepository(),
      balances: createFakeReferrerBalanceRepository(),
      rewards: createFakeReferrerRewardRepository(),
      withdrawals: createFakeReferrerWithdrawalRepository(),
      userFees: createFakeUserFeesRepository(),
    };
    clients = {
      outbox: createFakeOutboxPublisherMessageRepository(),
      rabbit: createFakeRabbitMQClient(),
    };

    // The withdraw-task flow writes the reservation and the outbox row in one transaction.
    (mongoose.connection as unknown as { transaction: unknown }).transaction = async <T>(
      fn: () => Promise<T>,
    ): Promise<T> => fn();

    app = buildApp(repositories, clients);
  });

  test('registerReferral: registers a referral that is visible through getReferrals', async () => {
    const created = await post(app, '/registerReferral', {
      userWallet: USER_WALLET,
      userId: 'user-1',
      referrerWallet: REFERRER_WALLET,
      referrerId: 'referrer-1',
    });

    expect(created.status).toBe(200);
    expect(created.body.userWallet).toBe(USER_WALLET);
    expect(created.body.referrerWallet).toBe(REFERRER_WALLET);
    expect(typeof created.body.id).toBe('string');
    expect(created.body).not.toHaveProperty('_id');

    const list = await post(app, '/getReferrals', { filter: { userWallet: USER_WALLET } });
    expect(list.status).toBe(200);
    expect(list.body).toHaveLength(1);
    expect(list.body[0].id).toBe(created.body.id);
    expect(list.body[0]).not.toHaveProperty('_id');
  });

  test('registerReferral: a second registration for the same user maps to 409 NOT_ALLOWED', async () => {
    await post(app, '/registerReferral', { userWallet: USER_WALLET, userId: 'user-1' });

    const duplicate = await post(app, '/registerReferral', { userWallet: REFERRER_WALLET, userId: 'user-1' });

    expect(duplicate.status).toBe(409);
    expect(duplicate.body).toEqual({
      error: { code: 'NOT_ALLOWED', message: 'User already has a referrer' },
    });
    expect(repositories.referrals.create).toHaveBeenCalledTimes(1);
  });

  test('registerReferral: self-referral maps to 409 NOT_ALLOWED', async () => {
    const response = await post(app, '/registerReferral', {
      userWallet: USER_WALLET,
      userId: 'user-1',
      referrerWallet: USER_WALLET,
      referrerId: 'referrer-1',
    });

    expect(response.status).toBe(409);
    expect(response.body).toEqual({
      error: { code: 'NOT_ALLOWED', message: 'User cannot refer themselves' },
    });
    expect(repositories.referrals.create).toHaveBeenCalledTimes(0);
  });

  test('registerReferral: an invalid wallet never reaches the repository', async () => {
    const response = await post(app, '/registerReferral', { userWallet: 'not-a-wallet', userId: 'user-1' });

    expect(response.status).not.toBe(200);
    expect(repositories.referrals.create).toHaveBeenCalledTimes(0);
  });

  test('createReferrerWithdrawTask: reserves the intent and blocks the next call', async () => {
    repositories.balances.seed({
      referrerWallet: REFERRER_WALLET,
      referrerId: 'referrer-1',
      chainId: CHAIN_ID,
      tokenAddress: TOKEN_ADDRESS,
      totalRewardAmount: '10000',
    });

    const created = await post(app, '/createReferrerWithdrawTask', WITHDRAW_TASK_BODY);

    expect(created.status).toBe(200);
    expect(created.body.approvalSignaturesTaskId).toMatch(/^[0-9a-f]{24}$/);
    expect(created.body.taskAmount).toBe('1000');
    expect(created.body.totalWithdrawnAmount).toBe('0');
    expect(typeof created.body.approvalSignaturesTaskExpired).toBe('number');
    expect(created.body).not.toHaveProperty('_id');

    expect(clients.outbox.create).toHaveBeenCalledTimes(1);
    const queued = clients.outbox.create.mock.calls[0][0] as any;
    const taskPayload = queued.payload;
    expect(queued.exchange).toBe('validate.exchange');
    expect(queued.routingKey).toBe('create');
    expect(queued.messageId).toBe(taskPayload.taskId);
    expect(taskPayload.ownerId).toBe('referrer-1');
    expect(taskPayload.ownerType).toBe('user');
    expect(taskPayload.requiredSignatures).toBe(3);
    expect(taskPayload.taskId).toBe(created.body.approvalSignaturesTaskId);

    const blocked = await post(app, '/createReferrerWithdrawTask', WITHDRAW_TASK_BODY);
    expect(blocked.status).toBe(409);
    expect(blocked.body.error.code).toBe('APPROVAL_ALREADY_PENDING');
    expect(clients.outbox.create).toHaveBeenCalledTimes(1);
  });

  test('createReferrerWithdrawTask: an unsupported chain maps to 403 NOT_ALLOWED', async () => {
    const response = await post(app, '/createReferrerWithdrawTask', {
      ...WITHDRAW_TASK_BODY,
      chainId: UNSUPPORTED_CHAIN_ID,
    });

    expect(response.status).toBe(403);
    expect(response.body).toEqual({
      error: { code: 'NOT_ALLOWED', message: `Chain ID ${UNSUPPORTED_CHAIN_ID} is not supported` },
    });
    expect(clients.outbox.create).toHaveBeenCalledTimes(0);
  });

  test('createReferrerWithdrawTask: a token without rewards maps to 403 NOT_ALLOWED', async () => {
    const response = await post(app, '/createReferrerWithdrawTask', WITHDRAW_TASK_BODY);

    expect(response.status).toBe(403);
    expect(response.body).toEqual({
      error: { code: 'NOT_ALLOWED', message: 'No referral rewards found for this token' },
    });
    expect(clients.outbox.create).toHaveBeenCalledTimes(0);
  });

  test('createReferrerWithdrawTask: an amount above the available rewards reports the available amount', async () => {
    repositories.balances.seed({
      referrerWallet: REFERRER_WALLET,
      referrerId: 'referrer-1',
      chainId: CHAIN_ID,
      tokenAddress: TOKEN_ADDRESS,
      totalRewardAmount: '250',
    });

    const response = await post(app, '/createReferrerWithdrawTask', { ...WITHDRAW_TASK_BODY, amount: '251' });

    expect(response.status).toBe(403);
    expect(response.body).toEqual({
      error: {
        code: 'NOT_ALLOWED',
        message: 'Requested amount exceeds available rewards. Available: 250',
      },
    });
  });

  test('getProtocolFees: filter and seeded documents round-trip through the HTTP layer', async () => {
    repositories.protocolFees.seed({
      eventType: 'Factory_CreateRWAFeeCollected',
      chainId: CHAIN_ID,
      userWallet: USER_WALLET,
      feeToken: TOKEN_ADDRESS,
      rwaAddress: RWA_ADDRESS,
      amount: '250',
      transactionHash: TRANSACTION_HASH,
      logIndex: 3,
      blockNumber: 99,
    });

    const response = await post(app, '/getProtocolFees', { filter: { userWallet: USER_WALLET } });

    expect(response.status).toBe(200);
    expect(response.body).toHaveLength(1);
    expect(response.body[0].eventType).toBe('Factory_CreateRWAFeeCollected');
    expect(response.body[0].feeToken).toBe(TOKEN_ADDRESS);
    expect(response.body[0].amount).toBe('250');
    expect(response.body[0].logIndex).toBe(3);
    expect(response.body[0]).not.toHaveProperty('_id');
  });

  test('getProtocolFees: pagination is applied by the repository', async () => {
    repositories.protocolFees.seed({
      eventType: 'Factory_CreateRWAFeeCollected',
      chainId: CHAIN_ID,
      userWallet: USER_WALLET,
      feeToken: TOKEN_ADDRESS,
      rwaAddress: RWA_ADDRESS,
      amount: '1',
      transactionHash: TRANSACTION_HASH,
      logIndex: 1,
      blockNumber: 1,
    });
    repositories.protocolFees.seed({
      eventType: 'Factory_CreatePoolFeeCollected',
      chainId: CHAIN_ID,
      userWallet: USER_WALLET,
      feeToken: TOKEN_ADDRESS,
      poolAddress: POOL_ADDRESS,
      rwaAddress: RWA_ADDRESS,
      amount: '2',
      transactionHash: TRANSACTION_HASH,
      logIndex: 2,
      blockNumber: 2,
    });

    const response = await post(app, '/getProtocolFees', {
      filter: { userWallet: USER_WALLET },
      limit: 1,
      offset: 1,
    });

    expect(response.status).toBe(200);
    expect(response.body).toHaveLength(1);
    expect(response.body[0].amount).toBe('2');
  });

  test('history endpoints: balances, rewards and withdrawals are listed and mapped', async () => {
    repositories.balances.seed({
      referrerWallet: REFERRER_WALLET,
      referrerId: 'referrer-1',
      chainId: CHAIN_ID,
      tokenAddress: TOKEN_ADDRESS,
      totalRewardAmount: '1000',
      totalWithdrawnAmount: '42',
      approvalSignaturesTaskId: 'task-9',
      approvalSignaturesTaskExpired: 1700000600,
    });
    repositories.rewards.seed({
      referrerWallet: REFERRER_WALLET,
      referrerId: 'referrer-1',
      referralWallet: USER_WALLET,
      chainId: CHAIN_ID,
      tokenAddress: TOKEN_ADDRESS,
      amount: '150',
      transactionHash: TRANSACTION_HASH,
      logIndex: 3,
      blockNumber: 99,
    });
    repositories.withdrawals.seed({
      referrerWallet: REFERRER_WALLET,
      referrerId: 'referrer-1',
      chainId: CHAIN_ID,
      tokenAddress: TOKEN_ADDRESS,
      amount: '7',
      transactionHash: TRANSACTION_HASH,
      logIndex: 4,
      blockNumber: 100,
    });

    const balancesList = await post(app, '/getReferrerBalances', { filter: { referrerId: 'referrer-1' } });
    expect(balancesList.status).toBe(200);
    expect(balancesList.body).toHaveLength(1);
    expect(balancesList.body[0].totalWithdrawnAmount).toBe('42');
    expect(balancesList.body[0].approvalSignaturesTaskId).toBe('task-9');
    expect(balancesList.body[0]).not.toHaveProperty('_id');

    const rewardsList = await post(app, '/getReferrerRewards', { filter: { referrerId: 'referrer-1' } });
    expect(rewardsList.status).toBe(200);
    expect(rewardsList.body).toHaveLength(1);
    expect(rewardsList.body[0].amount).toBe('150');
    expect(rewardsList.body[0].referralWallet).toBe(USER_WALLET);
    expect(rewardsList.body[0].logIndex).toBe(3);
    expect(rewardsList.body[0].blockNumber).toBe(99);

    const withdrawalsList = await post(app, '/getReferrerWithdrawals', { filter: { referrerId: 'referrer-1' } });
    expect(withdrawalsList.status).toBe(200);
    expect(withdrawalsList.body).toHaveLength(1);
    expect(withdrawalsList.body[0].amount).toBe('7');
    expect(withdrawalsList.body[0].referrerWallet).toBe(REFERRER_WALLET);
  });

  test('getUserFees: returns the base tier over HTTP', async () => {
    const response = await post(app, '/getUserFees', {
      userWallet: USER_WALLET,
      chainId: CHAIN_ID,
      feesTokenAddress: TOKEN_ADDRESS,
    });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      userWallet: USER_WALLET,
      chainId: CHAIN_ID,
      feesTokenAddress: TOKEN_ADDRESS,
      totalProtocolFees: '0',
      createRWAFee: '1000',
      createPoolFeeRatio: '1000',
    });
  });

  test('listing endpoints return empty arrays over HTTP', async () => {
    const referrals = await post(app, '/getReferrals', { filter: {} });
    expect(referrals.status).toBe(200);
    expect(referrals.body).toEqual([]);

    const protocolFees = await post(app, '/getProtocolFees', { filter: {} });
    expect(protocolFees.status).toBe(200);
    expect(protocolFees.body).toEqual([]);

    const withdrawals = await post(app, '/getReferrerWithdrawals', { filter: {} });
    expect(withdrawals.status).toBe(200);
    expect(withdrawals.body).toEqual([]);
  });
});
