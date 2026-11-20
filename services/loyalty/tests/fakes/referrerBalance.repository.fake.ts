/**
 * In-memory fake of ReferrerBalanceRepository for unit tests.
 *
 * Mirrors src/repositories/referrerBalance.repository.ts: one row per
 * (referrerWallet, referrerId, chainId, tokenAddress), $inc accumulation and
 * the cooldown-guarded withdraw task acquisition.
 */
import { mock } from 'bun:test';
import { Types } from 'mongoose';

export type FakeReferrerBalanceDoc = {
  _id: Types.ObjectId;
  referrerWallet: string;
  referrerId: string;
  chainId: string;
  tokenAddress: string;
  totalRewardAmount: Types.Decimal128;
  totalWithdrawnAmount: Types.Decimal128;
  taskId?: string;
  taskExpiredAt?: number;
  taskCooldown?: number;
  createdAt: number;
  updatedAt: number;
};

export type SeedReferrerBalanceInput = {
  referrerWallet: string;
  referrerId: string;
  chainId: string;
  tokenAddress: string;
  totalRewardAmount?: string;
  totalWithdrawnAmount?: string;
  taskId?: string;
  taskExpiredAt?: number;
  taskCooldown?: number;
  createdAt?: number;
  updatedAt?: number;
};

/** Adds two decimal strings; integers (the event values) stay exact via BigInt. */
function addDecimal(current: Types.Decimal128, amount: string): Types.Decimal128 {
  const base = current.toString();
  const sum =
    /^-?\d+$/.test(base) && /^-?\d+$/.test(amount) ? BigInt(base) + BigInt(amount) : Number(base) + Number(amount);
  return Types.Decimal128.fromString(String(sum));
}

function matchesFilter(doc: Record<string, unknown>, filter: Record<string, unknown>): boolean {
  return Object.entries(filter).every(([key, value]) => String(doc[key]) === String(value));
}

export function createFakeReferrerBalanceRepository() {
  const store = new Map<string, FakeReferrerBalanceDoc>();

  const insert = (input: SeedReferrerBalanceInput): FakeReferrerBalanceDoc => {
    const now = Math.floor(Date.now() / 1000);
    const doc: FakeReferrerBalanceDoc = {
      _id: new Types.ObjectId(),
      referrerWallet: input.referrerWallet,
      referrerId: input.referrerId,
      chainId: input.chainId,
      tokenAddress: input.tokenAddress,
      totalRewardAmount: Types.Decimal128.fromString(input.totalRewardAmount ?? '0'),
      totalWithdrawnAmount: Types.Decimal128.fromString(input.totalWithdrawnAmount ?? '0'),
      taskId: input.taskId,
      taskExpiredAt: input.taskExpiredAt,
      taskCooldown: input.taskCooldown,
      createdAt: input.createdAt ?? now,
      updatedAt: input.updatedAt ?? now,
    };
    store.set(doc._id.toString(), doc);
    return doc;
  };

  const findByKey = (referrerWallet: string, referrerId: string, chainId: string, tokenAddress: string) => {
    for (const doc of store.values()) {
      if (
        doc.referrerWallet === referrerWallet &&
        doc.referrerId === referrerId &&
        doc.chainId === chainId &&
        doc.tokenAddress === tokenAddress
      ) {
        return doc;
      }
    }
    return null;
  };

  const touch = (doc: FakeReferrerBalanceDoc) => {
    doc.updatedAt = Math.floor(Date.now() / 1000);
    store.set(doc._id.toString(), doc);
    return doc;
  };

  const repository = {
    store,

    /** Insert a document directly, bypassing the mocks (interaction counts stay untouched). */
    seed: (input: SeedReferrerBalanceInput): FakeReferrerBalanceDoc => insert(input),

    addRewardAmount: mock(
      async (referrerWallet: string, referrerId: string, chainId: string, tokenAddress: string, amount: string) => {
        const doc =
          findByKey(referrerWallet, referrerId, chainId, tokenAddress) ??
          insert({ referrerWallet, referrerId, chainId, tokenAddress });
        doc.totalRewardAmount = addDecimal(doc.totalRewardAmount, amount);
        return touch(doc);
      },
    ),

    addWithdrawnAmount: mock(
      async (referrerWallet: string, referrerId: string, chainId: string, tokenAddress: string, amount: string) => {
        const doc =
          findByKey(referrerWallet, referrerId, chainId, tokenAddress) ??
          insert({ referrerWallet, referrerId, chainId, tokenAddress });
        doc.totalWithdrawnAmount = addDecimal(doc.totalWithdrawnAmount, amount);
        return touch(doc);
      },
    ),

    acquireWithdrawTask: mock(
      async (
        referrerWallet: string,
        referrerId: string,
        chainId: string,
        tokenAddress: string,
        now: number,
        cooldown: number,
      ) => {
        const doc = findByKey(referrerWallet, referrerId, chainId, tokenAddress);
        if (!doc) return null;
        if (doc.taskCooldown !== undefined && doc.taskCooldown >= now) return null;
        doc.taskCooldown = cooldown;
        return touch(doc);
      },
    ),

    releaseWithdrawTask: mock(
      async (referrerWallet: string, referrerId: string, chainId: string, tokenAddress: string) => {
        const doc = findByKey(referrerWallet, referrerId, chainId, tokenAddress);
        if (doc) {
          delete doc.taskCooldown;
          touch(doc);
        }
      },
    ),

    setWithdrawTask: mock(
      async (
        referrerWallet: string,
        referrerId: string,
        chainId: string,
        tokenAddress: string,
        data: { taskId: string; taskExpiredAt: number; taskCooldown: number },
      ) => {
        const doc =
          findByKey(referrerWallet, referrerId, chainId, tokenAddress) ??
          insert({ referrerWallet, referrerId, chainId, tokenAddress });
        doc.taskId = data.taskId;
        doc.taskExpiredAt = data.taskExpiredAt;
        doc.taskCooldown = data.taskCooldown;
        return touch(doc);
      },
    ),

    findByReferrerAndToken: mock(
      async (referrerWallet: string, referrerId: string, chainId: string, tokenAddress: string) =>
        findByKey(referrerWallet, referrerId, chainId, tokenAddress),
    ),

    findAll: mock(
      async (
        filter: Record<string, unknown> = {},
        _sort: Record<string, 'asc' | 'desc'> = { createdAt: 'desc' },
        limit = 100,
        offset = 0,
      ) => {
        return Array.from(store.values())
          .filter((doc) => matchesFilter(doc as unknown as Record<string, unknown>, filter))
          .slice(offset, offset + limit);
      },
    ),
  };

  return repository;
}

export type FakeReferrerBalanceRepository = ReturnType<typeof createFakeReferrerBalanceRepository>;
