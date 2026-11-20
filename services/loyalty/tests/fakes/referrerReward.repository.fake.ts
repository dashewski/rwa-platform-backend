/**
 * In-memory fake of ReferrerRewardRepository for unit tests.
 *
 * Mirrors src/repositories/referrerReward.repository.ts: one immutable row per
 * accrual plus a per-referrer counter.
 */
import { mock } from 'bun:test';
import { Types } from 'mongoose';

export type FakeReferrerRewardDoc = {
  _id: Types.ObjectId;
  referrerWallet: string;
  referrerId: string;
  referralWallet: string;
  chainId: string;
  tokenAddress: string;
  amount: Types.Decimal128;
  transactionHash: string;
  logIndex: number;
  blockNumber: number;
  createdAt: number;
  updatedAt: number;
};

export type SeedReferrerRewardInput = {
  referrerWallet: string;
  referrerId: string;
  referralWallet: string;
  chainId: string;
  tokenAddress: string;
  amount: string;
  transactionHash: string;
  logIndex: number;
  blockNumber: number;
  createdAt?: number;
  updatedAt?: number;
};

function matchesFilter(doc: Record<string, unknown>, filter: Record<string, unknown>): boolean {
  return Object.entries(filter).every(([key, value]) => String(doc[key]) === String(value));
}

export function createFakeReferrerRewardRepository() {
  const store = new Map<string, FakeReferrerRewardDoc>();

  const insert = (input: SeedReferrerRewardInput): FakeReferrerRewardDoc => {
    const now = Math.floor(Date.now() / 1000);
    const doc: FakeReferrerRewardDoc = {
      _id: new Types.ObjectId(),
      referrerWallet: input.referrerWallet,
      referrerId: input.referrerId,
      referralWallet: input.referralWallet,
      chainId: input.chainId,
      tokenAddress: input.tokenAddress,
      amount: Types.Decimal128.fromString(input.amount),
      transactionHash: input.transactionHash,
      logIndex: input.logIndex,
      blockNumber: input.blockNumber,
      createdAt: input.createdAt ?? now,
      updatedAt: input.updatedAt ?? now,
    };
    store.set(doc._id.toString(), doc);
    return doc;
  };

  const repository = {
    store,

    /** Insert a document directly, bypassing the mocks (interaction counts stay untouched). */
    seed: (input: SeedReferrerRewardInput): FakeReferrerRewardDoc => insert(input),

    create: mock(async (data: SeedReferrerRewardInput) => insert(data)),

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

    countByReferrer: mock(async (referrerWallet: string, chainId: string, tokenAddress: string) => {
      let count = 0;
      for (const doc of store.values()) {
        if (doc.referrerWallet === referrerWallet && doc.chainId === chainId && doc.tokenAddress === tokenAddress) {
          count += 1;
        }
      }
      return count;
    }),
  };

  return repository;
}

export type FakeReferrerRewardRepository = ReturnType<typeof createFakeReferrerRewardRepository>;
