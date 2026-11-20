/**
 * In-memory fake of ReferrerWithdrawalRepository for unit tests.
 *
 * Mirrors src/repositories/referrerWithdrawal.repository.ts: one immutable row
 * per on-chain withdrawal.
 */
import { mock } from 'bun:test';
import { Types } from 'mongoose';

export type FakeReferrerWithdrawalDoc = {
  _id: Types.ObjectId;
  referrerWallet: string;
  referrerId: string;
  chainId: string;
  tokenAddress: string;
  amount: Types.Decimal128;
  transactionHash: string;
  logIndex: number;
  blockNumber: number;
  createdAt: number;
  updatedAt: number;
};

export type SeedReferrerWithdrawalInput = {
  referrerWallet: string;
  referrerId: string;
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

export function createFakeReferrerWithdrawalRepository() {
  const store = new Map<string, FakeReferrerWithdrawalDoc>();

  const insert = (input: SeedReferrerWithdrawalInput): FakeReferrerWithdrawalDoc => {
    const now = Math.floor(Date.now() / 1000);
    const doc: FakeReferrerWithdrawalDoc = {
      _id: new Types.ObjectId(),
      referrerWallet: input.referrerWallet,
      referrerId: input.referrerId,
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
    seed: (input: SeedReferrerWithdrawalInput): FakeReferrerWithdrawalDoc => insert(input),

    create: mock(async (data: SeedReferrerWithdrawalInput) => insert(data)),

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

export type FakeReferrerWithdrawalRepository = ReturnType<typeof createFakeReferrerWithdrawalRepository>;
