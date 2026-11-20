/**
 * Unit tests for the gateway DAO query resolvers.
 *
 * Every DAO resolver is a thin pass-through to the dao service: it forwards
 * { filter, sort, limit, offset } and returns the upstream payload. The eden
 * client is an in-memory mock — no network, no database, no broker.
 *
 * Auth note: none of the DAO queries checks ctx.user, so they work for
 * anonymous callers as well.
 */
import { describe, expect, test } from 'bun:test';
import type { GraphQLResolveInfo } from 'graphql';
import type { GraphQLContext } from '../../src/graphql/context/types';
import { createFakeContext } from '../fakes/context.fake';
import { edenError, edenOk } from '../fakes/clients.fake';
import { getDaoUsers } from '../../src/graphql/modules/dao/resolvers/queries/getDaoUsers';
import { getPlatformTokenTransfers } from '../../src/graphql/modules/dao/resolvers/queries/getPlatformTokenTransfers';
import { getStakingHistory } from '../../src/graphql/modules/dao/resolvers/queries/getStakingHistory';
import { getProposals } from '../../src/graphql/modules/dao/resolvers/queries/getProposals';
import { getProposalVotes } from '../../src/graphql/modules/dao/resolvers/queries/getProposalVotes';
import { getTimelockTasks } from '../../src/graphql/modules/dao/resolvers/queries/getTimelockTasks';
import { getTreasuryWithdrawals } from '../../src/graphql/modules/dao/resolvers/queries/getTreasuryWithdrawals';
import { getTreasuryRewardsRounds } from '../../src/graphql/modules/dao/resolvers/queries/getTreasuryRewardsRounds';
import { getTreasuryRewardsRoundClaims } from '../../src/graphql/modules/dao/resolvers/queries/getTreasuryRewardsRoundClaims';

const INFO = {} as GraphQLResolveInfo;

/** One row that is structurally valid for every DAO output type. */
const ROW = {
  id: 'row-1',
  user: '',
  platformTokenBalance: '0',
  platformTokenStakedAmount: '0',
  stakingLockTimestamp: 0,
  accruedPoints: '0',
  burnedPoints: '0',
  currentPoints: '0',
  totalPoints: '0',
  availablePoints: '0',
  votingPower: '0',
  from: '',
  to: '',
  tokenAddress: '',
  amount: '0',
  staker: '',
  type: 'stake',
  newVotingPower: '0',
  proposalId: '',
  voter: '',
  support: false,
  weight: '0',
  reason: '',
  proposer: '',
  target: '',
  data: '',
  description: '',
  creationTime: 0,
  endTime: 0,
  executed: false,
  cancelled: false,
  eta: 0,
  creationTx: '',
  creationBlockNumber: 0,
  creationLogIndex: 0,
  token: '',
  isNative: false,
  roundId: '',
  totalTokenAmount: '0',
  totalPointsAmount: '0',
  burnedPointsAmount: '0',
  deadline: 0,
  isStoped: false,
  burned: '0',
  paid: '0',
  chainId: '56',
  transactionHash: '',
  logIndex: 0,
  blockNumber: 0,
  createdAt: 0,
  updatedAt: 0,
};

const FILTER_INPUT = {
  filter: { chainId: '56' },
  sort: { createdAt: 'desc' },
  limit: 25,
  offset: 50,
};

describe('gateway dao resolvers (unit, fake eden clients)', () => {
  test('getDaoUsers: forwards filter, sort and pagination and returns the data', async () => {
    const fake = createFakeContext();
    fake.clients.daoClient.getDaoUsers.post.mockImplementation(async () => edenOk([ROW]));

    const result = await getDaoUsers!(
      null as never,
      { input: FILTER_INPUT } as never,
      fake as unknown as GraphQLContext,
      INFO,
    );

    expect(fake.clients.daoClient.getDaoUsers.post).toHaveBeenCalledTimes(1);
    expect(fake.clients.daoClient.getDaoUsers.post).toHaveBeenCalledWith(FILTER_INPUT);
    expect(result).toEqual([ROW]);
  });

  test('getDaoUsers: defaults filter/sort to {} when input is omitted (no auth guard)', async () => {
    const fake = createFakeContext();
    fake.clients.daoClient.getDaoUsers.post.mockImplementation(async () => edenOk([ROW]));

    const result = await getDaoUsers!(null as never, {} as never, fake as unknown as GraphQLContext, INFO);

    expect(fake.clients.daoClient.getDaoUsers.post).toHaveBeenCalledWith({
      filter: {},
      sort: {},
      limit: undefined,
      offset: undefined,
    });
    expect(result).toEqual([ROW]);
  });

  test('getDaoUsers: maps an upstream failure to 502 BAD_GATEWAY', async () => {
    const fake = createFakeContext();
    fake.clients.daoClient.getDaoUsers.post.mockImplementation(async () =>
      edenError(500, 'INTERNAL_ERROR', 'boom'),
    );

    await expect(
      getDaoUsers!(null as never, {} as never, fake as unknown as GraphQLContext, INFO),
    ).rejects.toMatchObject({ statusCode: 502, code: 'BAD_GATEWAY' });
  });

  test('getPlatformTokenTransfers: forwards filter, sort and pagination and returns the data', async () => {
    const fake = createFakeContext();
    fake.clients.daoClient.getPlatformTokenTransfers.post.mockImplementation(async () => edenOk([ROW]));

    const result = await getPlatformTokenTransfers!(
      null as never,
      { input: FILTER_INPUT } as never,
      fake as unknown as GraphQLContext,
      INFO,
    );

    expect(fake.clients.daoClient.getPlatformTokenTransfers.post).toHaveBeenCalledWith(FILTER_INPUT);
    expect(result).toEqual([ROW]);
  });

  test('getPlatformTokenTransfers: maps an upstream failure to 502 BAD_GATEWAY', async () => {
    const fake = createFakeContext();
    fake.clients.daoClient.getPlatformTokenTransfers.post.mockImplementation(async () =>
      edenError(500, 'INTERNAL_ERROR', 'boom'),
    );

    await expect(
      getPlatformTokenTransfers!(null as never, {} as never, fake as unknown as GraphQLContext, INFO),
    ).rejects.toMatchObject({ statusCode: 502, code: 'BAD_GATEWAY' });
  });

  test('getStakingHistory: forwards filter, sort and pagination and returns the data', async () => {
    const fake = createFakeContext();
    fake.clients.daoClient.getStakingHistory.post.mockImplementation(async () => edenOk([ROW]));

    const result = await getStakingHistory!(
      null as never,
      { input: FILTER_INPUT } as never,
      fake as unknown as GraphQLContext,
      INFO,
    );

    expect(fake.clients.daoClient.getStakingHistory.post).toHaveBeenCalledWith(FILTER_INPUT);
    expect(result).toEqual([ROW]);
  });

  test('getStakingHistory: maps an upstream failure to 502 BAD_GATEWAY', async () => {
    const fake = createFakeContext();
    fake.clients.daoClient.getStakingHistory.post.mockImplementation(async () =>
      edenError(500, 'INTERNAL_ERROR', 'boom'),
    );

    await expect(
      getStakingHistory!(null as never, {} as never, fake as unknown as GraphQLContext, INFO),
    ).rejects.toMatchObject({ statusCode: 502, code: 'BAD_GATEWAY' });
  });

  test('getProposals: forwards filter, sort and pagination and returns the data', async () => {
    const fake = createFakeContext();
    fake.clients.daoClient.getProposals.post.mockImplementation(async () => edenOk([ROW]));

    const result = await getProposals!(
      null as never,
      { input: FILTER_INPUT } as never,
      fake as unknown as GraphQLContext,
      INFO,
    );

    expect(fake.clients.daoClient.getProposals.post).toHaveBeenCalledWith(FILTER_INPUT);
    expect(result).toEqual([ROW]);
  });

  test('getProposals: defaults filter/sort to {} when input is omitted (no auth guard)', async () => {
    const fake = createFakeContext();
    fake.clients.daoClient.getProposals.post.mockImplementation(async () => edenOk([ROW]));

    const result = await getProposals!(null as never, {} as never, fake as unknown as GraphQLContext, INFO);

    expect(fake.clients.daoClient.getProposals.post).toHaveBeenCalledWith({
      filter: {},
      sort: {},
      limit: undefined,
      offset: undefined,
    });
    expect(result).toEqual([ROW]);
  });

  test('getProposals: maps an upstream failure to 502 BAD_GATEWAY', async () => {
    const fake = createFakeContext();
    fake.clients.daoClient.getProposals.post.mockImplementation(async () =>
      edenError(500, 'INTERNAL_ERROR', 'boom'),
    );

    await expect(
      getProposals!(null as never, {} as never, fake as unknown as GraphQLContext, INFO),
    ).rejects.toMatchObject({ statusCode: 502, code: 'BAD_GATEWAY' });
  });

  test('getProposalVotes: forwards filter, sort and pagination and returns the data', async () => {
    const fake = createFakeContext();
    fake.clients.daoClient.getProposalVotes.post.mockImplementation(async () => edenOk([ROW]));

    const result = await getProposalVotes!(
      null as never,
      { input: FILTER_INPUT } as never,
      fake as unknown as GraphQLContext,
      INFO,
    );

    expect(fake.clients.daoClient.getProposalVotes.post).toHaveBeenCalledWith(FILTER_INPUT);
    expect(result).toEqual([ROW]);
  });

  test('getProposalVotes: maps an upstream failure to 502 BAD_GATEWAY', async () => {
    const fake = createFakeContext();
    fake.clients.daoClient.getProposalVotes.post.mockImplementation(async () =>
      edenError(500, 'INTERNAL_ERROR', 'boom'),
    );

    await expect(
      getProposalVotes!(null as never, {} as never, fake as unknown as GraphQLContext, INFO),
    ).rejects.toMatchObject({ statusCode: 502, code: 'BAD_GATEWAY' });
  });

  test('getTimelockTasks: forwards filter, sort and pagination and returns the data', async () => {
    const fake = createFakeContext();
    fake.clients.daoClient.getTimelockTasks.post.mockImplementation(async () => edenOk([ROW]));

    const result = await getTimelockTasks!(
      null as never,
      { input: FILTER_INPUT } as never,
      fake as unknown as GraphQLContext,
      INFO,
    );

    expect(fake.clients.daoClient.getTimelockTasks.post).toHaveBeenCalledWith(FILTER_INPUT);
    expect(result).toEqual([ROW]);
  });

  test('getTimelockTasks: maps an upstream failure to 502 BAD_GATEWAY', async () => {
    const fake = createFakeContext();
    fake.clients.daoClient.getTimelockTasks.post.mockImplementation(async () =>
      edenError(500, 'INTERNAL_ERROR', 'boom'),
    );

    await expect(
      getTimelockTasks!(null as never, {} as never, fake as unknown as GraphQLContext, INFO),
    ).rejects.toMatchObject({ statusCode: 502, code: 'BAD_GATEWAY' });
  });

  test('getTreasuryWithdrawals: forwards filter, sort and pagination and returns the data', async () => {
    const fake = createFakeContext();
    fake.clients.daoClient.getTreasuryWithdrawals.post.mockImplementation(async () => edenOk([ROW]));

    const result = await getTreasuryWithdrawals!(
      null as never,
      { input: FILTER_INPUT } as never,
      fake as unknown as GraphQLContext,
      INFO,
    );

    expect(fake.clients.daoClient.getTreasuryWithdrawals.post).toHaveBeenCalledWith(FILTER_INPUT);
    expect(result).toEqual([ROW]);
  });

  test('getTreasuryWithdrawals: maps an upstream failure to 502 BAD_GATEWAY', async () => {
    const fake = createFakeContext();
    fake.clients.daoClient.getTreasuryWithdrawals.post.mockImplementation(async () =>
      edenError(500, 'INTERNAL_ERROR', 'boom'),
    );

    await expect(
      getTreasuryWithdrawals!(null as never, {} as never, fake as unknown as GraphQLContext, INFO),
    ).rejects.toMatchObject({ statusCode: 502, code: 'BAD_GATEWAY' });
  });

  test('getTreasuryRewardsRounds: forwards filter, sort and pagination and returns the data', async () => {
    const fake = createFakeContext();
    fake.clients.daoClient.getTreasuryRewardsRounds.post.mockImplementation(async () => edenOk([ROW]));

    const result = await getTreasuryRewardsRounds!(
      null as never,
      { input: FILTER_INPUT } as never,
      fake as unknown as GraphQLContext,
      INFO,
    );

    expect(fake.clients.daoClient.getTreasuryRewardsRounds.post).toHaveBeenCalledWith(FILTER_INPUT);
    expect(result).toEqual([ROW]);
  });

  test('getTreasuryRewardsRounds: defaults filter/sort to {} when input is omitted (no auth guard)', async () => {
    const fake = createFakeContext();
    fake.clients.daoClient.getTreasuryRewardsRounds.post.mockImplementation(async () => edenOk([ROW]));

    const result = await getTreasuryRewardsRounds!(null as never, {} as never, fake as unknown as GraphQLContext, INFO);

    expect(fake.clients.daoClient.getTreasuryRewardsRounds.post).toHaveBeenCalledWith({
      filter: {},
      sort: {},
      limit: undefined,
      offset: undefined,
    });
    expect(result).toEqual([ROW]);
  });

  test('getTreasuryRewardsRounds: maps an upstream failure to 502 BAD_GATEWAY', async () => {
    const fake = createFakeContext();
    fake.clients.daoClient.getTreasuryRewardsRounds.post.mockImplementation(async () =>
      edenError(500, 'INTERNAL_ERROR', 'boom'),
    );

    await expect(
      getTreasuryRewardsRounds!(null as never, {} as never, fake as unknown as GraphQLContext, INFO),
    ).rejects.toMatchObject({ statusCode: 502, code: 'BAD_GATEWAY' });
  });

  test('getTreasuryRewardsRoundClaims: forwards filter, sort and pagination and returns the data', async () => {
    const fake = createFakeContext();
    fake.clients.daoClient.getTreasuryRewardsRoundClaims.post.mockImplementation(async () => edenOk([ROW]));

    const result = await getTreasuryRewardsRoundClaims!(
      null as never,
      { input: FILTER_INPUT } as never,
      fake as unknown as GraphQLContext,
      INFO,
    );

    expect(fake.clients.daoClient.getTreasuryRewardsRoundClaims.post).toHaveBeenCalledWith(FILTER_INPUT);
    expect(result).toEqual([ROW]);
  });

  test('getTreasuryRewardsRoundClaims: maps an upstream failure to 502 BAD_GATEWAY', async () => {
    const fake = createFakeContext();
    fake.clients.daoClient.getTreasuryRewardsRoundClaims.post.mockImplementation(async () =>
      edenError(500, 'INTERNAL_ERROR', 'boom'),
    );

    await expect(
      getTreasuryRewardsRoundClaims!(null as never, {} as never, fake as unknown as GraphQLContext, INFO),
    ).rejects.toMatchObject({ statusCode: 502, code: 'BAD_GATEWAY' });
  });
});
