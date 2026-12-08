/**
 * Unit tests for the gateway loyalty resolvers.
 *
 * Resolvers are plain functions called directly with a fake GraphQL context
 * ({ clients, user }). The eden clients are in-memory mocks — no network, no
 * database, no broker.
 *
 * Auth note: the two mutations require an authenticated caller (401
 * UNAUTHORIZED); the six queries are unauthenticated pass-throughs.
 */
import { describe, expect, test } from 'bun:test';
import type { GraphQLResolveInfo } from 'graphql';
import type { GraphQLContext } from '../../src/graphql/context/types';
import { createFakeContext, fakeUser } from '../fakes/context.fake';
import { edenError, edenOk } from '../fakes/clients.fake';
import { createReferrerWithdrawTask } from '../../src/graphql/modules/loyalty/resolvers/mutations/createReferrerWithdrawTask';
import { registerReferral } from '../../src/graphql/modules/loyalty/resolvers/mutations/registerReferral';
import { getProtocolFees } from '../../src/graphql/modules/loyalty/resolvers/queries/getProtocolFees';
import { getReferrals } from '../../src/graphql/modules/loyalty/resolvers/queries/getReferrals';
import { getReferrerBalances } from '../../src/graphql/modules/loyalty/resolvers/queries/getReferrerBalances';
import { getReferrerRewards } from '../../src/graphql/modules/loyalty/resolvers/queries/getReferrerRewards';
import { getReferrerWithdrawals } from '../../src/graphql/modules/loyalty/resolvers/queries/getReferrerWithdrawals';
import { getUserFees } from '../../src/graphql/modules/loyalty/resolvers/queries/getUserFees';

const INFO = {} as GraphQLResolveInfo;

const PROTOCOL_FEES_ROW = {
  id: 'row-1',
  eventType: 'Factory_CreateRWAFeeCollected',
  chainId: '97',
  userWallet: '0x1111111111111111111111111111111111111111',
  feeToken: '0x2222222222222222222222222222222222222222',
  poolAddress: undefined,
  rwaAddress: '0x3333333333333333333333333333333333333333',
  amount: '1000',
  transactionHash: '0xabc',
  logIndex: 0,
  blockNumber: 0,
  createdAt: 0,
  updatedAt: 0,
};

const REFERRAL_ROW = {
  id: 'row-1',
  userWallet: '0x1111111111111111111111111111111111111111',
  userId: 'user-1',
  referrerWallet: '0x2222222222222222222222222222222222222222',
  referrerId: 'referrer-1',
  createdAt: 0,
  updatedAt: 0,
};

const REFERRER_BALANCE_ROW = {
  id: 'row-1',
  referrerWallet: '0x1111111111111111111111111111111111111111',
  referrerId: 'referrer-1',
  chainId: '97',
  tokenAddress: '0x2222222222222222222222222222222222222222',
  totalRewardAmount: '0',
  totalWithdrawnAmount: '0',
  approvalSignaturesTaskId: undefined,
  approvalSignaturesTaskExpired: undefined,
  approvalSignaturesTaskAvailableAt: 0,
  createdAt: 0,
  updatedAt: 0,
};

const REFERRER_REWARD_ROW = {
  id: 'row-1',
  referrerWallet: '0x1111111111111111111111111111111111111111',
  referrerId: 'referrer-1',
  referralWallet: '0x3333333333333333333333333333333333333333',
  chainId: '97',
  tokenAddress: '0x2222222222222222222222222222222222222222',
  amount: '0',
  transactionHash: '0xabc',
  logIndex: 0,
  blockNumber: 0,
  createdAt: 0,
  updatedAt: 0,
};

const REFERRER_WITHDRAWAL_ROW = {
  id: 'row-1',
  referrerWallet: '0x1111111111111111111111111111111111111111',
  referrerId: 'referrer-1',
  chainId: '97',
  tokenAddress: '0x2222222222222222222222222222222222222222',
  amount: '0',
  transactionHash: '0xabc',
  logIndex: 0,
  blockNumber: 0,
  createdAt: 0,
  updatedAt: 0,
};

const USER_FEES_ROW = {
  userWallet: '0x1111111111111111111111111111111111111111',
  chainId: '97',
  feesTokenAddress: '0x2222222222222222222222222222222222222222',
  totalProtocolFees: '0',
  createRWAFee: '1000',
  createPoolFeeRatio: '1000',
};

/** Full auth-service user records; wallets are read from these. */
const CALLER = { id: 'user-1', wallet: '0x2222222222222222222222222222222222222222' };
const REFERRER = { id: 'referrer-2', wallet: '0x3333333333333333333333333333333333333333' };

const FILTER_INPUT = {
  filter: { userId: 'user-1' },
  sort: { createdAt: 'desc' },
  limit: 10,
  offset: 20,
};

const DEFAULTED_INPUT = {
  filter: {},
  sort: {},
  limit: undefined,
  offset: undefined,
};

describe('gateway loyalty resolvers (unit, fake eden clients)', () => {
  test('getProtocolFees: forwards filter, sort and pagination and returns the data', async () => {
    const fake = createFakeContext();
    fake.clients.loyaltyClient.getProtocolFees.post.mockImplementation(async () => edenOk([PROTOCOL_FEES_ROW]));

    const result = await getProtocolFees!(
      null as never,
      { input: FILTER_INPUT } as never,
      fake as unknown as GraphQLContext,
      INFO,
    );

    expect(fake.clients.loyaltyClient.getProtocolFees.post).toHaveBeenCalledTimes(1);
    expect(fake.clients.loyaltyClient.getProtocolFees.post).toHaveBeenCalledWith(FILTER_INPUT);
    expect(result).toEqual([PROTOCOL_FEES_ROW]);
  });

  test('getProtocolFees: defaults filter/sort to {} when input is omitted and needs no caller', async () => {
    const fake = createFakeContext();
    fake.clients.loyaltyClient.getProtocolFees.post.mockImplementation(async () => edenOk([PROTOCOL_FEES_ROW]));

    const result = await getProtocolFees!(null as never, {} as never, fake as unknown as GraphQLContext, INFO);

    expect(fake.clients.loyaltyClient.getProtocolFees.post).toHaveBeenCalledWith(DEFAULTED_INPUT);
    expect(result).toEqual([PROTOCOL_FEES_ROW]);
  });

  test('getProtocolFees: maps an upstream failure to 502 BAD_GATEWAY', async () => {
    const fake = createFakeContext();
    fake.clients.loyaltyClient.getProtocolFees.post.mockImplementation(async () =>
      edenError(500, 'INTERNAL_ERROR', 'boom'),
    );

    await expect(
      getProtocolFees!(null as never, {} as never, fake as unknown as GraphQLContext, INFO),
    ).rejects.toMatchObject({ statusCode: 502, code: 'BAD_GATEWAY' });
  });

  test('getReferrals: forwards filter, sort and pagination and returns the data', async () => {
    const fake = createFakeContext();
    fake.clients.loyaltyClient.getReferrals.post.mockImplementation(async () => edenOk([REFERRAL_ROW]));

    const result = await getReferrals!(
      null as never,
      { input: FILTER_INPUT } as never,
      fake as unknown as GraphQLContext,
      INFO,
    );

    expect(fake.clients.loyaltyClient.getReferrals.post).toHaveBeenCalledTimes(1);
    expect(fake.clients.loyaltyClient.getReferrals.post).toHaveBeenCalledWith(FILTER_INPUT);
    expect(result).toEqual([REFERRAL_ROW]);
  });

  test('getReferrals: defaults filter/sort to {} when input is omitted and needs no caller', async () => {
    const fake = createFakeContext();
    fake.clients.loyaltyClient.getReferrals.post.mockImplementation(async () => edenOk([REFERRAL_ROW]));

    const result = await getReferrals!(null as never, {} as never, fake as unknown as GraphQLContext, INFO);

    expect(fake.clients.loyaltyClient.getReferrals.post).toHaveBeenCalledWith(DEFAULTED_INPUT);
    expect(result).toEqual([REFERRAL_ROW]);
  });

  test('getReferrals: maps an upstream failure to 502 BAD_GATEWAY', async () => {
    const fake = createFakeContext();
    fake.clients.loyaltyClient.getReferrals.post.mockImplementation(async () =>
      edenError(500, 'INTERNAL_ERROR', 'boom'),
    );

    await expect(
      getReferrals!(null as never, {} as never, fake as unknown as GraphQLContext, INFO),
    ).rejects.toMatchObject({ statusCode: 502, code: 'BAD_GATEWAY' });
  });

  test('getReferrerBalances: forwards filter, sort and pagination and returns the data', async () => {
    const fake = createFakeContext();
    fake.clients.loyaltyClient.getReferrerBalances.post.mockImplementation(async () => edenOk([REFERRER_BALANCE_ROW]));

    const result = await getReferrerBalances!(
      null as never,
      { input: FILTER_INPUT } as never,
      fake as unknown as GraphQLContext,
      INFO,
    );

    expect(fake.clients.loyaltyClient.getReferrerBalances.post).toHaveBeenCalledTimes(1);
    expect(fake.clients.loyaltyClient.getReferrerBalances.post).toHaveBeenCalledWith(FILTER_INPUT);
    expect(result).toEqual([REFERRER_BALANCE_ROW]);
  });

  test('getReferrerBalances: defaults filter/sort to {} when input is omitted and needs no caller', async () => {
    const fake = createFakeContext();
    fake.clients.loyaltyClient.getReferrerBalances.post.mockImplementation(async () => edenOk([REFERRER_BALANCE_ROW]));

    const result = await getReferrerBalances!(null as never, {} as never, fake as unknown as GraphQLContext, INFO);

    expect(fake.clients.loyaltyClient.getReferrerBalances.post).toHaveBeenCalledWith(DEFAULTED_INPUT);
    expect(result).toEqual([REFERRER_BALANCE_ROW]);
  });

  test('getReferrerBalances: maps an upstream failure to 502 BAD_GATEWAY', async () => {
    const fake = createFakeContext();
    fake.clients.loyaltyClient.getReferrerBalances.post.mockImplementation(async () =>
      edenError(500, 'INTERNAL_ERROR', 'boom'),
    );

    await expect(
      getReferrerBalances!(null as never, {} as never, fake as unknown as GraphQLContext, INFO),
    ).rejects.toMatchObject({ statusCode: 502, code: 'BAD_GATEWAY' });
  });

  test('getReferrerRewards: forwards filter, sort and pagination and returns the data', async () => {
    const fake = createFakeContext();
    fake.clients.loyaltyClient.getReferrerRewards.post.mockImplementation(async () => edenOk([REFERRER_REWARD_ROW]));

    const result = await getReferrerRewards!(
      null as never,
      { input: FILTER_INPUT } as never,
      fake as unknown as GraphQLContext,
      INFO,
    );

    expect(fake.clients.loyaltyClient.getReferrerRewards.post).toHaveBeenCalledTimes(1);
    expect(fake.clients.loyaltyClient.getReferrerRewards.post).toHaveBeenCalledWith(FILTER_INPUT);
    expect(result).toEqual([REFERRER_REWARD_ROW]);
  });

  test('getReferrerRewards: defaults filter/sort to {} when input is omitted and needs no caller', async () => {
    const fake = createFakeContext();
    fake.clients.loyaltyClient.getReferrerRewards.post.mockImplementation(async () => edenOk([REFERRER_REWARD_ROW]));

    const result = await getReferrerRewards!(null as never, {} as never, fake as unknown as GraphQLContext, INFO);

    expect(fake.clients.loyaltyClient.getReferrerRewards.post).toHaveBeenCalledWith(DEFAULTED_INPUT);
    expect(result).toEqual([REFERRER_REWARD_ROW]);
  });

  test('getReferrerRewards: maps an upstream failure to 502 BAD_GATEWAY', async () => {
    const fake = createFakeContext();
    fake.clients.loyaltyClient.getReferrerRewards.post.mockImplementation(async () =>
      edenError(500, 'INTERNAL_ERROR', 'boom'),
    );

    await expect(
      getReferrerRewards!(null as never, {} as never, fake as unknown as GraphQLContext, INFO),
    ).rejects.toMatchObject({ statusCode: 502, code: 'BAD_GATEWAY' });
  });

  test('getReferrerWithdrawals: forwards filter, sort and pagination and returns the data', async () => {
    const fake = createFakeContext();
    fake.clients.loyaltyClient.getReferrerWithdrawals.post.mockImplementation(async () => edenOk([REFERRER_WITHDRAWAL_ROW]));

    const result = await getReferrerWithdrawals!(
      null as never,
      { input: FILTER_INPUT } as never,
      fake as unknown as GraphQLContext,
      INFO,
    );

    expect(fake.clients.loyaltyClient.getReferrerWithdrawals.post).toHaveBeenCalledTimes(1);
    expect(fake.clients.loyaltyClient.getReferrerWithdrawals.post).toHaveBeenCalledWith(FILTER_INPUT);
    expect(result).toEqual([REFERRER_WITHDRAWAL_ROW]);
  });

  test('getReferrerWithdrawals: defaults filter/sort to {} when input is omitted and needs no caller', async () => {
    const fake = createFakeContext();
    fake.clients.loyaltyClient.getReferrerWithdrawals.post.mockImplementation(async () => edenOk([REFERRER_WITHDRAWAL_ROW]));

    const result = await getReferrerWithdrawals!(null as never, {} as never, fake as unknown as GraphQLContext, INFO);

    expect(fake.clients.loyaltyClient.getReferrerWithdrawals.post).toHaveBeenCalledWith(DEFAULTED_INPUT);
    expect(result).toEqual([REFERRER_WITHDRAWAL_ROW]);
  });

  test('getReferrerWithdrawals: maps an upstream failure to 502 BAD_GATEWAY', async () => {
    const fake = createFakeContext();
    fake.clients.loyaltyClient.getReferrerWithdrawals.post.mockImplementation(async () =>
      edenError(500, 'INTERNAL_ERROR', 'boom'),
    );

    await expect(
      getReferrerWithdrawals!(null as never, {} as never, fake as unknown as GraphQLContext, INFO),
    ).rejects.toMatchObject({ statusCode: 502, code: 'BAD_GATEWAY' });
  });

  test('getUserFees: forwards the wallet, chain and token and returns the fee tier', async () => {
    const fake = createFakeContext();
    fake.clients.loyaltyClient.getUserFees.post.mockImplementation(async () => edenOk(USER_FEES_ROW));

    const input = {
      userWallet: USER_FEES_ROW.userWallet,
      chainId: USER_FEES_ROW.chainId,
      feesTokenAddress: USER_FEES_ROW.feesTokenAddress,
    };

    const result = await getUserFees!(
      null as never,
      { input } as never,
      fake as unknown as GraphQLContext,
      INFO,
    );

    expect(fake.clients.loyaltyClient.getUserFees.post).toHaveBeenCalledTimes(1);
    expect(fake.clients.loyaltyClient.getUserFees.post).toHaveBeenCalledWith(input);
    expect(result).toEqual(USER_FEES_ROW);
  });

  test('getUserFees: maps an upstream failure to 502 BAD_GATEWAY', async () => {
    const fake = createFakeContext();
    fake.clients.loyaltyClient.getUserFees.post.mockImplementation(async () =>
      edenError(500, 'INTERNAL_ERROR', 'boom'),
    );

    await expect(
      getUserFees!(
        null as never,
        {
          input: {
            userWallet: USER_FEES_ROW.userWallet,
            chainId: USER_FEES_ROW.chainId,
            feesTokenAddress: USER_FEES_ROW.feesTokenAddress,
          },
        } as never,
        fake as unknown as GraphQLContext,
        INFO,
      ),
    ).rejects.toMatchObject({ statusCode: 502, code: 'BAD_GATEWAY' });
  });

  test('registerReferral: rejects an anonymous caller with 401 UNAUTHORIZED', async () => {
    const fake = createFakeContext();

    await expect(
      registerReferral!(
        null as never,
        { input: { referrerId: null } } as never,
        fake as unknown as GraphQLContext,
        INFO,
      ),
    ).rejects.toMatchObject({ statusCode: 401, code: 'UNAUTHORIZED' });
    expect(fake.clients.authClient.getUser.post).not.toHaveBeenCalled();
    expect(fake.clients.loyaltyClient.registerReferral.post).not.toHaveBeenCalled();
  });

  test('registerReferral: registers without a referrer when referrerId is omitted', async () => {
    const fake = createFakeContext({ user: fakeUser });
    fake.clients.authClient.getUser.post.mockImplementation(async () => edenOk(CALLER));
    fake.clients.loyaltyClient.registerReferral.post.mockImplementation(async () => edenOk(REFERRAL_ROW));

    const result = await registerReferral!(
      null as never,
      { input: {} } as never,
      fake as unknown as GraphQLContext,
      INFO,
    );

    // Caller wallet is resolved from the auth service, not taken from the context user.
    expect(fake.clients.authClient.getUser.post).toHaveBeenCalledTimes(1);
    expect(fake.clients.authClient.getUser.post).toHaveBeenCalledWith({ userId: 'user-1' });
    expect(fake.clients.loyaltyClient.registerReferral.post).toHaveBeenCalledWith({
      userWallet: CALLER.wallet,
      userId: 'user-1',
      referrerWallet: undefined,
      referrerId: undefined,
    });
    expect(result).toEqual(REFERRAL_ROW);
  });

  test('registerReferral: resolves the referrer wallet from the auth service when referrerId is set', async () => {
    const fake = createFakeContext({ user: fakeUser });
    fake.clients.authClient.getUser.post
      .mockImplementationOnce(async () => edenOk(CALLER))
      .mockImplementationOnce(async () => edenOk(REFERRER));
    fake.clients.loyaltyClient.registerReferral.post.mockImplementation(async () => edenOk(REFERRAL_ROW));

    const result = await registerReferral!(
      null as never,
      { input: { referrerId: 'referrer-2' } } as never,
      fake as unknown as GraphQLContext,
      INFO,
    );

    // First the caller, then the referrer.
    expect(fake.clients.authClient.getUser.post).toHaveBeenCalledTimes(2);
    expect(fake.clients.authClient.getUser.post).toHaveBeenCalledWith({ userId: 'user-1' });
    expect(fake.clients.authClient.getUser.post).toHaveBeenCalledWith({ userId: 'referrer-2' });
    expect(fake.clients.loyaltyClient.registerReferral.post).toHaveBeenCalledWith({
      userWallet: CALLER.wallet,
      userId: 'user-1',
      referrerWallet: REFERRER.wallet,
      referrerId: 'referrer-2',
    });
    expect(result).toEqual(REFERRAL_ROW);
  });

  test('registerReferral: a failed referrer lookup is swallowed and the referral is registered without a wallet', async () => {
    const fake = createFakeContext({ user: fakeUser });
    fake.clients.authClient.getUser.post
      .mockImplementationOnce(async () => edenOk(CALLER))
      .mockImplementationOnce(async () => edenError(404, 'NOT_FOUND', 'no referrer'));
    fake.clients.loyaltyClient.registerReferral.post.mockImplementation(async () => edenOk(REFERRAL_ROW));

    const result = await registerReferral!(
      null as never,
      { input: { referrerId: 'referrer-2' } } as never,
      fake as unknown as GraphQLContext,
      INFO,
    );

    // Faithful to src: the referrer lookup error is ignored, not propagated.
    expect(fake.clients.loyaltyClient.registerReferral.post).toHaveBeenCalledWith({
      userWallet: CALLER.wallet,
      userId: 'user-1',
      referrerWallet: undefined,
      referrerId: 'referrer-2',
    });
    expect(result).toEqual(REFERRAL_ROW);
  });

  test('registerReferral: maps a failed caller lookup to 502 BAD_GATEWAY without calling the loyalty service', async () => {
    const fake = createFakeContext({ user: fakeUser });
    fake.clients.authClient.getUser.post.mockImplementation(async () => edenError(500, 'INTERNAL_ERROR', 'boom'));

    await expect(
      registerReferral!(null as never, { input: {} } as never, fake as unknown as GraphQLContext, INFO),
    ).rejects.toMatchObject({ statusCode: 502, code: 'BAD_GATEWAY' });
    expect(fake.clients.loyaltyClient.registerReferral.post).not.toHaveBeenCalled();
  });

  test('registerReferral: maps a failed registration to 502 BAD_GATEWAY', async () => {
    const fake = createFakeContext({ user: fakeUser });
    fake.clients.authClient.getUser.post.mockImplementation(async () => edenOk(CALLER));
    fake.clients.loyaltyClient.registerReferral.post.mockImplementation(async () =>
      edenError(500, 'INTERNAL_ERROR', 'boom'),
    );

    await expect(
      registerReferral!(null as never, { input: {} } as never, fake as unknown as GraphQLContext, INFO),
    ).rejects.toMatchObject({ statusCode: 502, code: 'BAD_GATEWAY' });
  });

  test('createReferrerWithdrawTask: rejects an anonymous caller with 401 UNAUTHORIZED', async () => {
    const fake = createFakeContext();

    await expect(
      createReferrerWithdrawTask!(
        null as never,
        { input: { chainId: '56', tokenAddress: '0x4444444444444444444444444444444444444444', amount: '1000' } } as never,
        fake as unknown as GraphQLContext,
        INFO,
      ),
    ).rejects.toMatchObject({ statusCode: 401, code: 'UNAUTHORIZED' });
    expect(fake.clients.authClient.getUser.post).not.toHaveBeenCalled();
    expect(fake.clients.loyaltyClient.createReferrerWithdrawTask.post).not.toHaveBeenCalled();
  });

  test('createReferrerWithdrawTask: fills the referrer wallet from auth and forwards the input', async () => {
    const fake = createFakeContext({ user: fakeUser });
    fake.clients.authClient.getUser.post.mockImplementation(async () => edenOk(CALLER));
    fake.clients.loyaltyClient.createReferrerWithdrawTask.post.mockImplementation(async () => edenOk(REFERRER_BALANCE_ROW));

    const result = await createReferrerWithdrawTask!(
      null as never,
      { input: { chainId: '56', tokenAddress: '0x4444444444444444444444444444444444444444', amount: '1000' } } as never,
      fake as unknown as GraphQLContext,
      INFO,
    );

    expect(fake.clients.authClient.getUser.post).toHaveBeenCalledWith({ userId: 'user-1' });
    expect(fake.clients.loyaltyClient.createReferrerWithdrawTask.post).toHaveBeenCalledWith({
      referrerWallet: CALLER.wallet,
      referrerId: 'user-1',
      chainId: '56',
      tokenAddress: '0x4444444444444444444444444444444444444444',
      amount: '1000',
    });
    expect(result).toEqual(REFERRER_BALANCE_ROW);
  });

  test('createReferrerWithdrawTask: maps a failed caller lookup to 502 BAD_GATEWAY without calling the loyalty service', async () => {
    const fake = createFakeContext({ user: fakeUser });
    fake.clients.authClient.getUser.post.mockImplementation(async () => edenError(500, 'INTERNAL_ERROR', 'boom'));

    await expect(
      createReferrerWithdrawTask!(
        null as never,
        { input: { chainId: '56', tokenAddress: '0x4444', amount: '1000' } } as never,
        fake as unknown as GraphQLContext,
        INFO,
      ),
    ).rejects.toMatchObject({ statusCode: 502, code: 'BAD_GATEWAY' });
    expect(fake.clients.loyaltyClient.createReferrerWithdrawTask.post).not.toHaveBeenCalled();
  });

  test('createReferrerWithdrawTask: maps a failed task creation to 502 BAD_GATEWAY', async () => {
    const fake = createFakeContext({ user: fakeUser });
    fake.clients.authClient.getUser.post.mockImplementation(async () => edenOk(CALLER));
    fake.clients.loyaltyClient.createReferrerWithdrawTask.post.mockImplementation(async () =>
      edenError(500, 'INTERNAL_ERROR', 'boom'),
    );

    await expect(
      createReferrerWithdrawTask!(
        null as never,
        { input: { chainId: '56', tokenAddress: '0x4444', amount: '1000' } } as never,
        fake as unknown as GraphQLContext,
        INFO,
      ),
    ).rejects.toMatchObject({ statusCode: 502, code: 'BAD_GATEWAY' });
  });
});
