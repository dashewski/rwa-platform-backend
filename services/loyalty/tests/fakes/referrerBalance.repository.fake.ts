/**
 * In-memory fake of ReferrerBalanceRepository for unit tests.
 *
 * Mirrors src/repositories/referrerBalance.repository.ts: one row per
 * (referrerWallet, referrerId, chainId, tokenAddress), $inc accumulation and
 * the CAS-guarded approval signatures reservation.
 */
import { mock } from 'bun:test';
import { Types } from 'mongoose';
import { AppError } from '@shared/errors/app-errors';

/** Mirrors the repository $set: the reclaim time is frozen at reservation time. */
const GRACE_SECONDS = 300;
const availableAtOf = (expired?: number | null) =>
  expired === undefined || expired === null ? 0 : expired + GRACE_SECONDS;

export type FakeReferrerBalanceDoc = {
  _id: Types.ObjectId;
  referrerWallet: string;
  referrerId: string;
  chainId: string;
  tokenAddress: string;
  totalRewardAmount: Types.Decimal128;
  totalWithdrawnAmount: Types.Decimal128;
  approvalSignaturesTaskId?: string | null;
  approvalSignaturesTaskExpired?: number;
  approvalSignaturesTaskAvailableAt?: number;
  taskAmount?: string;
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
  approvalSignaturesTaskId?: string | null;
  approvalSignaturesTaskExpired?: number;
  approvalSignaturesTaskAvailableAt?: number;
  taskAmount?: string;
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
      approvalSignaturesTaskId: input.approvalSignaturesTaskId ?? null,
      approvalSignaturesTaskExpired: input.approvalSignaturesTaskExpired ?? 0,
      approvalSignaturesTaskAvailableAt:
        input.approvalSignaturesTaskAvailableAt ?? availableAtOf(input.approvalSignaturesTaskExpired),
      taskAmount: input.taskAmount,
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

    reserveApprovalSignatures: mock(
      async (
        referrerWallet: string,
        referrerId: string,
        chainId: string,
        tokenAddress: string,
        data: { taskId: string; expired: number; taskAmount: string },
      ) => {
        const doc = findByKey(referrerWallet, referrerId, chainId, tokenAddress);
        if (!doc) {
          throw new AppError({
            message: `Referrer balance ${referrerWallet} not found`,
            statusCode: 404,
            code: 'NOT_FOUND',
          });
        }

        // Mirrors the mongoose filter: the CAS compares the stored cooldown
        // (expired + grace, frozen at reservation time).
        const now = Math.floor(Date.now() / 1000);
        if ((doc.approvalSignaturesTaskAvailableAt ?? 0) > now) {
          throw new AppError({
            message: `Referrer balance ${referrerWallet} already has an active approval signatures task`,
            statusCode: 409,
            code: 'APPROVAL_ALREADY_PENDING',
          });
        }

        doc.approvalSignaturesTaskId = data.taskId;
        doc.approvalSignaturesTaskExpired = data.expired;
        doc.approvalSignaturesTaskAvailableAt = availableAtOf(data.expired);
        doc.taskAmount = data.taskAmount;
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
