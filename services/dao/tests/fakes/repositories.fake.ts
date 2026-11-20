/**
 * In-memory fakes of the dao repositories for unit tests.
 *
 * Проверяем только dao.service.ts, поэтому все репозитории подменены
 * in-memory фейками: ни базы, ни брокера, ни сети. Публичный API каждого
 * фейка повторяет настоящий репозиторий, каждая запись обёрнута в mock().
 */
import { mock } from 'bun:test';
import { Types } from 'mongoose';

const now = () => Math.floor(Date.now() / 1000);

function matchesFilter(doc: Record<string, unknown>, filter: Record<string, unknown> = {}): boolean {
  return Object.entries(filter).every(([key, value]) => String(doc[key]) === String(value));
}

function slice<T>(docs: T[], limit = 100, offset = 0): T[] {
  return docs.slice(offset, offset + limit);
}

/* ---------------------------------------------------------------- daoUser */

export type FakeDaoUserDoc = {
  _id: Types.ObjectId;
  user: string;
  platformTokenBalance: string;
  platformTokenStakedAmount: string;
  stakingLockTimestamp: number;
  nowStakeTime: number;
  accruedPoints: string;
  burnedPoints: string;
  chainId: string;
  createdAt: number;
  updatedAt: number;
};

export function createFakeDaoUserRepository() {
  const store = new Map<string, FakeDaoUserDoc>();
  const key = (user: string, chainId: string) => `${chainId}:${user}`;

  const ensure = (user: string, chainId: string): FakeDaoUserDoc => {
    const existing = store.get(key(user, chainId));
    if (existing) return existing;

    const timestamp = now();
    const doc: FakeDaoUserDoc = {
      _id: new Types.ObjectId(),
      user,
      platformTokenBalance: '0',
      platformTokenStakedAmount: '0',
      stakingLockTimestamp: 0,
      nowStakeTime: 0,
      accruedPoints: '0',
      burnedPoints: '0',
      chainId,
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    store.set(key(user, chainId), doc);
    return doc;
  };

  return {
    store,

    create: mock(async (data: { user: string; chainId: string }) => {
      const doc = ensure(data.user, data.chainId);
      return doc;
    }),

    incrementBalance: mock(async (user: string, chainId: string, delta: string) => {
      const doc = ensure(user, chainId);
      doc.platformTokenBalance = (BigInt(doc.platformTokenBalance) + BigInt(delta)).toString();
      doc.updatedAt = now();
      return doc;
    }),

    setStakedAmount: mock(async (user: string, chainId: string, amount: string) => {
      const doc = ensure(user, chainId);
      doc.platformTokenStakedAmount = amount;
      doc.updatedAt = now();
      return doc;
    }),

    setPointsState: mock(async (user: string, chainId: string, accruedPoints: string, nowStakeTime: number) => {
      const doc = ensure(user, chainId);
      doc.accruedPoints = accruedPoints;
      doc.nowStakeTime = nowStakeTime;
      doc.updatedAt = now();
      return doc;
    }),

    addBurnedPoints: mock(async (user: string, chainId: string, burned: string) => {
      const doc = ensure(user, chainId);
      doc.burnedPoints = (BigInt(doc.burnedPoints) + BigInt(burned)).toString();
      doc.updatedAt = now();
      return doc;
    }),

    setStakingLockTimestamp: mock(async (user: string, chainId: string, timestamp: number) => {
      const doc = ensure(user, chainId);
      doc.stakingLockTimestamp = timestamp;
      doc.updatedAt = now();
      return doc;
    }),

    findOne: mock(async (user: string, chainId: string) => store.get(key(user, chainId)) ?? null),

    findAll: mock(
      async (filter: Record<string, unknown> = {}, _sort?: unknown, limit = 100, offset = 0) =>
        slice(Array.from(store.values()).filter((doc) => matchesFilter(doc, filter)), limit, offset),
    ),
  };
}

export type FakeDaoUserRepository = ReturnType<typeof createFakeDaoUserRepository>;

/* ----------------------------------------------- platformTokenTransfer */

export type FakePlatformTokenTransferDoc = {
  _id: Types.ObjectId;
  from: string;
  to: string;
  tokenAddress: string;
  amount: string;
  chainId: string;
  transactionHash: string;
  logIndex: number;
  blockNumber: number;
  createdAt: number;
  updatedAt: number;
};

export type CreatePlatformTokenTransferInput = Omit<
  FakePlatformTokenTransferDoc,
  '_id' | 'createdAt' | 'updatedAt'
>;

export function createFakePlatformTokenTransferRepository() {
  const store = new Map<string, FakePlatformTokenTransferDoc>();
  const key = (doc: { transactionHash: string; logIndex: number }) => `${doc.transactionHash}:${doc.logIndex}`;

  return {
    store,

    create: mock(async (data: CreatePlatformTokenTransferInput) => {
      const timestamp = now();
      const doc: FakePlatformTokenTransferDoc = {
        _id: new Types.ObjectId(),
        createdAt: timestamp,
        updatedAt: timestamp,
        ...data,
      };
      store.set(key(doc), doc);
      return doc;
    }),

    findByUser: mock(async (user: string, chainId: string, limit = 100, offset = 0) =>
      slice(
        Array.from(store.values()).filter(
          (doc) => doc.chainId === chainId && (doc.from === user || doc.to === user),
        ),
        limit,
        offset,
      ),
    ),

    findAll: mock(
      async (filter: Record<string, unknown> = {}, _sort?: unknown, limit = 100, offset = 0) =>
        slice(Array.from(store.values()).filter((doc) => matchesFilter(doc, filter)), limit, offset),
    ),
  };
}

export type FakePlatformTokenTransferRepository = ReturnType<typeof createFakePlatformTokenTransferRepository>;

/* ------------------------------------------------------- stakingHistory */

export type FakeStakingHistoryDoc = {
  _id: Types.ObjectId;
  staker: string;
  type: 'stake' | 'unstake';
  amount: string;
  newVotingPower: string;
  chainId: string;
  transactionHash: string;
  logIndex: number;
  blockNumber: number;
  createdAt: number;
  updatedAt: number;
};

export type CreateStakingHistoryInput = Omit<FakeStakingHistoryDoc, '_id' | 'createdAt' | 'updatedAt'>;

export function createFakeStakingHistoryRepository() {
  const store = new Map<string, FakeStakingHistoryDoc>();
  const key = (doc: { transactionHash: string; logIndex: number }) => `${doc.transactionHash}:${doc.logIndex}`;

  return {
    store,

    create: mock(async (data: CreateStakingHistoryInput) => {
      const timestamp = now();
      const doc: FakeStakingHistoryDoc = {
        _id: new Types.ObjectId(),
        createdAt: timestamp,
        updatedAt: timestamp,
        ...data,
      };
      store.set(key(doc), doc);
      return doc;
    }),

    findByStaker: mock(async (staker: string, chainId: string, limit = 100, offset = 0) =>
      slice(
        Array.from(store.values()).filter((doc) => doc.chainId === chainId && doc.staker === staker),
        limit,
        offset,
      ),
    ),

    findAll: mock(
      async (filter: Record<string, unknown> = {}, _sort?: unknown, limit = 100, offset = 0) =>
        slice(Array.from(store.values()).filter((doc) => matchesFilter(doc, filter)), limit, offset),
    ),
  };
}

export type FakeStakingHistoryRepository = ReturnType<typeof createFakeStakingHistoryRepository>;

/* ------------------------------------------------------------- proposal */

export type FakeProposalDoc = {
  _id: Types.ObjectId;
  proposalId: string;
  proposer: string;
  target: string;
  data: string;
  description: string;
  creationTime: number;
  endTime: number;
  executed: boolean;
  cancelled: boolean;
  chainId: string;
  transactionHash: string;
  logIndex: number;
  blockNumber: number;
  createdAt: number;
  updatedAt: number;
};

export type CreateProposalInput = Omit<
  FakeProposalDoc,
  '_id' | 'createdAt' | 'updatedAt' | 'executed' | 'cancelled'
>;

export function createFakeProposalRepository() {
  const store = new Map<string, FakeProposalDoc>();
  const find = (chainId: string, proposalId: string) =>
    Array.from(store.values()).find((doc) => doc.chainId === chainId && doc.proposalId === proposalId);

  return {
    store,

    create: mock(async (data: CreateProposalInput) => {
      const timestamp = now();
      const doc: FakeProposalDoc = {
        _id: new Types.ObjectId(),
        executed: false,
        cancelled: false,
        createdAt: timestamp,
        updatedAt: timestamp,
        ...data,
      };
      store.set(doc._id.toString(), doc);
      return doc;
    }),

    setExecuted: mock(async (chainId: string, proposalId: string) => {
      const doc = find(chainId, proposalId);
      if (!doc) return null;
      doc.executed = true;
      doc.updatedAt = now();
      return doc;
    }),

    setCancelled: mock(async (chainId: string, proposalId: string) => {
      const doc = find(chainId, proposalId);
      if (!doc) return null;
      doc.cancelled = true;
      doc.updatedAt = now();
      return doc;
    }),

    findOne: mock(async (chainId: string, proposalId: string) => find(chainId, proposalId) ?? null),

    findAll: mock(
      async (filter: Record<string, unknown> = {}, _sort?: unknown, limit = 100, offset = 0) =>
        slice(Array.from(store.values()).filter((doc) => matchesFilter(doc, filter)), limit, offset),
    ),
  };
}

export type FakeProposalRepository = ReturnType<typeof createFakeProposalRepository>;

/* --------------------------------------------------------- proposalVote */

export type FakeProposalVoteDoc = {
  _id: Types.ObjectId;
  proposalId: string;
  voter: string;
  support: boolean;
  weight: string;
  reason: string;
  chainId: string;
  transactionHash: string;
  logIndex: number;
  blockNumber: number;
  createdAt: number;
  updatedAt: number;
};

export type CreateProposalVoteInput = Omit<FakeProposalVoteDoc, '_id' | 'createdAt' | 'updatedAt'>;

export function createFakeProposalVoteRepository() {
  const store = new Map<string, FakeProposalVoteDoc>();

  return {
    store,

    create: mock(async (data: CreateProposalVoteInput) => {
      const timestamp = now();
      const doc: FakeProposalVoteDoc = {
        _id: new Types.ObjectId(),
        createdAt: timestamp,
        updatedAt: timestamp,
        ...data,
      };
      store.set(doc._id.toString(), doc);
      return doc;
    }),

    findByProposal: mock(async (chainId: string, proposalId: string) =>
      Array.from(store.values()).filter((doc) => doc.chainId === chainId && doc.proposalId === proposalId),
    ),

    findByVoter: mock(async (voter: string, chainId: string, limit = 100, offset = 0) =>
      slice(
        Array.from(store.values()).filter((doc) => doc.chainId === chainId && doc.voter === voter),
        limit,
        offset,
      ),
    ),

    findAll: mock(
      async (filter: Record<string, unknown> = {}, _sort?: unknown, limit = 100, offset = 0) =>
        slice(Array.from(store.values()).filter((doc) => matchesFilter(doc, filter)), limit, offset),
    ),
  };
}

export type FakeProposalVoteRepository = ReturnType<typeof createFakeProposalVoteRepository>;

/* --------------------------------------------------------- timelockTask */

export type FakeTimelockTaskDoc = {
  _id: Types.ObjectId;
  target: string;
  data: string;
  eta: number;
  executed: boolean;
  cancelled: boolean;
  chainId: string;
  creationTx: string;
  creationBlockNumber: number;
  creationLogIndex: number;
  executeTx?: string;
  executeBlockNumber?: number;
  executeLogIndex?: number;
  cancelledTx?: string;
  cancelledBlockNumber?: number;
  cancelledLogIndex?: number;
  createdAt: number;
  updatedAt: number;
};

export type CreateTimelockTaskInput = Omit<
  FakeTimelockTaskDoc,
  '_id' | 'createdAt' | 'updatedAt' | 'executed' | 'cancelled'
>;

export function createFakeTimelockTaskRepository() {
  const store = new Map<string, FakeTimelockTaskDoc>();
  const find = (chainId: string, target: string, data: string, eta: number) =>
    Array.from(store.values()).find(
      (doc) => doc.chainId === chainId && doc.target === target && doc.data === data && doc.eta === eta,
    );

  return {
    store,

    create: mock(async (data: CreateTimelockTaskInput) => {
      const timestamp = now();
      const doc: FakeTimelockTaskDoc = {
        _id: new Types.ObjectId(),
        executed: false,
        cancelled: false,
        createdAt: timestamp,
        updatedAt: timestamp,
        ...data,
      };
      store.set(doc._id.toString(), doc);
      return doc;
    }),

    setExecuted: mock(
      async (
        chainId: string,
        target: string,
        data: string,
        eta: number,
        executeTx: string,
        executeBlockNumber: number,
        executeLogIndex: number,
      ) => {
        const doc = find(chainId, target, data, eta);
        if (!doc) return null;
        doc.executed = true;
        doc.executeTx = executeTx;
        doc.executeBlockNumber = executeBlockNumber;
        doc.executeLogIndex = executeLogIndex;
        doc.updatedAt = now();
        return doc;
      },
    ),

    setCancelled: mock(
      async (
        chainId: string,
        target: string,
        data: string,
        eta: number,
        cancelledTx: string,
        cancelledBlockNumber: number,
        cancelledLogIndex: number,
      ) => {
        const doc = find(chainId, target, data, eta);
        if (!doc) return null;
        doc.cancelled = true;
        doc.cancelledTx = cancelledTx;
        doc.cancelledBlockNumber = cancelledBlockNumber;
        doc.cancelledLogIndex = cancelledLogIndex;
        doc.updatedAt = now();
        return doc;
      },
    ),

    findAll: mock(
      async (filter: Record<string, unknown> = {}, _sort?: unknown, limit = 100, offset = 0) =>
        slice(Array.from(store.values()).filter((doc) => matchesFilter(doc, filter)), limit, offset),
    ),
  };
}

export type FakeTimelockTaskRepository = ReturnType<typeof createFakeTimelockTaskRepository>;

/* -------------------------------------------- treasuryWithdrawalHistory */

export type FakeTreasuryWithdrawalDoc = {
  _id: Types.ObjectId;
  to: string;
  token: string;
  amount: string;
  chainId: string;
  transactionHash: string;
  logIndex: number;
  blockNumber: number;
  createdAt: number;
  updatedAt: number;
};

export type CreateTreasuryWithdrawalInput = Omit<FakeTreasuryWithdrawalDoc, '_id' | 'createdAt' | 'updatedAt'>;

export function createFakeTreasuryWithdrawalHistoryRepository() {
  const store = new Map<string, FakeTreasuryWithdrawalDoc>();

  return {
    store,

    create: mock(async (data: CreateTreasuryWithdrawalInput) => {
      const timestamp = now();
      const doc: FakeTreasuryWithdrawalDoc = {
        _id: new Types.ObjectId(),
        createdAt: timestamp,
        updatedAt: timestamp,
        ...data,
      };
      store.set(doc._id.toString(), doc);
      return doc;
    }),

    findByRecipient: mock(async (to: string, chainId: string, limit = 100, offset = 0) =>
      slice(
        Array.from(store.values()).filter((doc) => doc.chainId === chainId && doc.to === to),
        limit,
        offset,
      ),
    ),

    findAll: mock(
      async (filter: Record<string, unknown> = {}, _sort?: unknown, limit = 100, offset = 0) =>
        slice(Array.from(store.values()).filter((doc) => matchesFilter(doc, filter)), limit, offset),
    ),
  };
}

export type FakeTreasuryWithdrawalHistoryRepository = ReturnType<
  typeof createFakeTreasuryWithdrawalHistoryRepository
>;

/* --------------------------------------------------- treasuryRewardsRound */

export type FakeTreasuryRewardsRoundDoc = {
  _id: Types.ObjectId;
  roundId: string;
  token: string;
  totalTokenAmount: string;
  totalPointsAmount: string;
  burnedPointsAmount: string;
  deadline: number;
  isStoped: boolean;
  chainId: string;
  transactionHash: string;
  logIndex: number;
  blockNumber: number;
  createdAt: number;
  updatedAt: number;
};

export type CreateTreasuryRewardsRoundInput = Omit<
  FakeTreasuryRewardsRoundDoc,
  '_id' | 'createdAt' | 'updatedAt' | 'burnedPointsAmount' | 'isStoped'
>;

export function createFakeTreasuryRewardsRoundRepository() {
  const store = new Map<string, FakeTreasuryRewardsRoundDoc>();
  const find = (chainId: string, roundId: string) =>
    Array.from(store.values()).find((doc) => doc.chainId === chainId && doc.roundId === roundId);

  return {
    store,

    create: mock(async (data: CreateTreasuryRewardsRoundInput) => {
      const timestamp = now();
      const doc: FakeTreasuryRewardsRoundDoc = {
        _id: new Types.ObjectId(),
        burnedPointsAmount: '0',
        isStoped: false,
        createdAt: timestamp,
        updatedAt: timestamp,
        ...data,
      };
      store.set(doc._id.toString(), doc);
      return doc;
    }),

    incrementBurnedPoints: mock(async (chainId: string, roundId: string, burned: string) => {
      const doc = find(chainId, roundId);
      if (!doc) return null;
      doc.burnedPointsAmount = (BigInt(doc.burnedPointsAmount) + BigInt(burned)).toString();
      doc.updatedAt = now();
      return doc;
    }),

    setStoped: mock(async (chainId: string, roundId: string) => {
      const doc = find(chainId, roundId);
      if (!doc) return null;
      doc.isStoped = true;
      doc.updatedAt = now();
      return doc;
    }),

    findOne: mock(async (chainId: string, roundId: string) => find(chainId, roundId) ?? null),

    findAll: mock(
      async (filter: Record<string, unknown> = {}, _sort?: unknown, limit = 100, offset = 0) =>
        slice(Array.from(store.values()).filter((doc) => matchesFilter(doc, filter)), limit, offset),
    ),
  };
}

export type FakeTreasuryRewardsRoundRepository = ReturnType<typeof createFakeTreasuryRewardsRoundRepository>;

/* ---------------------------------------------- treasuryRewardsRoundClaim */

export type FakeTreasuryRewardsRoundClaimDoc = {
  _id: Types.ObjectId;
  roundId: string;
  user: string;
  token: string;
  burned: string;
  paid: string;
  chainId: string;
  transactionHash: string;
  logIndex: number;
  blockNumber: number;
  createdAt: number;
  updatedAt: number;
};

export type CreateTreasuryRewardsRoundClaimInput = Omit<
  FakeTreasuryRewardsRoundClaimDoc,
  '_id' | 'createdAt' | 'updatedAt'
>;

export function createFakeTreasuryRewardsRoundClaimRepository() {
  const store = new Map<string, FakeTreasuryRewardsRoundClaimDoc>();

  return {
    store,

    create: mock(async (data: CreateTreasuryRewardsRoundClaimInput) => {
      const timestamp = now();
      const doc: FakeTreasuryRewardsRoundClaimDoc = {
        _id: new Types.ObjectId(),
        createdAt: timestamp,
        updatedAt: timestamp,
        ...data,
      };
      store.set(doc._id.toString(), doc);
      return doc;
    }),

    findByRound: mock(async (chainId: string, roundId: string, limit = 100, offset = 0) =>
      slice(
        Array.from(store.values()).filter((doc) => doc.chainId === chainId && doc.roundId === roundId),
        limit,
        offset,
      ),
    ),

    findByUser: mock(async (user: string, chainId: string, limit = 100, offset = 0) =>
      slice(
        Array.from(store.values()).filter((doc) => doc.chainId === chainId && doc.user === user),
        limit,
        offset,
      ),
    ),

    findAll: mock(
      async (filter: Record<string, unknown> = {}, _sort?: unknown, limit = 100, offset = 0) =>
        slice(Array.from(store.values()).filter((doc) => matchesFilter(doc, filter)), limit, offset),
    ),
  };
}

export type FakeTreasuryRewardsRoundClaimRepository = ReturnType<
  typeof createFakeTreasuryRewardsRoundClaimRepository
>;
