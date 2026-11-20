/**
 * In-memory fake of ProtocolFeesRepository for unit tests.
 *
 * The real repository writes one immutable row per commission event and reads
 * them back with findAll. The public API mirrors
 * src/repositories/protocolFees.repository.ts and every method is wrapped in
 * bun:test mock() so interactions can be asserted.
 */
import { mock } from 'bun:test';
import { Types } from 'mongoose';

export type FakeProtocolFeesDoc = {
  _id: Types.ObjectId;
  eventType: string;
  chainId: string;
  userWallet: string;
  feeToken: string;
  poolAddress?: string;
  rwaAddress: string;
  amount: Types.Decimal128;
  transactionHash: string;
  logIndex: number;
  blockNumber: number;
  createdAt: number;
  updatedAt: number;
};

export type SeedProtocolFeesInput = {
  eventType: string;
  chainId: string;
  userWallet: string;
  feeToken: string;
  poolAddress?: string;
  rwaAddress: string;
  /** The service hands over an already-built Decimal128; the seed helper takes a string. */
  amount: string | Types.Decimal128;
  transactionHash: string;
  logIndex: number;
  blockNumber: number;
  createdAt?: number;
  updatedAt?: number;
};

/** The service builds Decimal128 itself; seeds pass plain strings. */
function toDecimal(value: string | Types.Decimal128): Types.Decimal128 {
  return typeof value === 'string' ? Types.Decimal128.fromString(value) : value;
}

function matchesFilter(doc: Record<string, unknown>, filter: Record<string, unknown>): boolean {
  return Object.entries(filter).every(([key, value]) => String(doc[key]) === String(value));
}

export function createFakeProtocolFeesRepository() {
  const store = new Map<string, FakeProtocolFeesDoc>();

  const insert = (input: SeedProtocolFeesInput): FakeProtocolFeesDoc => {
    const now = Math.floor(Date.now() / 1000);
    const doc: FakeProtocolFeesDoc = {
      _id: new Types.ObjectId(),
      eventType: input.eventType,
      chainId: input.chainId,
      userWallet: input.userWallet,
      feeToken: input.feeToken,
      poolAddress: input.poolAddress,
      rwaAddress: input.rwaAddress,
      amount: toDecimal(input.amount),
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
    seed: (input: SeedProtocolFeesInput): FakeProtocolFeesDoc => insert(input),

    create: mock(async (data: SeedProtocolFeesInput) => insert(data)),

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

export type FakeProtocolFeesRepository = ReturnType<typeof createFakeProtocolFeesRepository>;
