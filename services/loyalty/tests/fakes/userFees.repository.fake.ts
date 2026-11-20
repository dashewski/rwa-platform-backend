/**
 * In-memory fake of UserFeesRepository for unit tests.
 *
 * Mirrors src/repositories/userFees.repository.ts: one row per
 * (userWallet, chainId, feesTokenAddress) with a $inc-accumulated total.
 */
import { mock } from 'bun:test';
import { Types } from 'mongoose';

export type FakeUserFeesDoc = {
  _id: Types.ObjectId;
  userWallet: string;
  chainId: string;
  feesTokenAddress: string;
  totalProtocolFees: Types.Decimal128;
  createdAt: number;
  updatedAt: number;
};

export type SeedUserFeesInput = {
  userWallet: string;
  chainId: string;
  feesTokenAddress: string;
  totalProtocolFees?: string;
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

export function createFakeUserFeesRepository() {
  const store = new Map<string, FakeUserFeesDoc>();

  const insert = (input: SeedUserFeesInput): FakeUserFeesDoc => {
    const now = Math.floor(Date.now() / 1000);
    const doc: FakeUserFeesDoc = {
      _id: new Types.ObjectId(),
      userWallet: input.userWallet,
      chainId: input.chainId,
      feesTokenAddress: input.feesTokenAddress,
      totalProtocolFees: Types.Decimal128.fromString(input.totalProtocolFees ?? '0'),
      createdAt: input.createdAt ?? now,
      updatedAt: input.updatedAt ?? now,
    };
    store.set(doc._id.toString(), doc);
    return doc;
  };

  const findByKey = (userWallet: string, chainId: string, feesTokenAddress: string) => {
    for (const doc of store.values()) {
      if (doc.userWallet === userWallet && doc.chainId === chainId && doc.feesTokenAddress === feesTokenAddress) {
        return doc;
      }
    }
    return null;
  };

  const repository = {
    store,

    /** Insert a document directly, bypassing the mocks (interaction counts stay untouched). */
    seed: (input: SeedUserFeesInput): FakeUserFeesDoc => insert(input),

    addProtocolFees: mock(async (userWallet: string, chainId: string, feesTokenAddress: string, amount: string) => {
      const doc = findByKey(userWallet, chainId, feesTokenAddress) ?? insert({ userWallet, chainId, feesTokenAddress });
      doc.totalProtocolFees = addDecimal(doc.totalProtocolFees, amount);
      doc.updatedAt = Math.floor(Date.now() / 1000);
      store.set(doc._id.toString(), doc);
      return doc;
    }),

    findByWalletAndToken: mock(
      async (userWallet: string, chainId: string, feesTokenAddress: string) =>
        findByKey(userWallet, chainId, feesTokenAddress),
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

export type FakeUserFeesRepository = ReturnType<typeof createFakeUserFeesRepository>;
