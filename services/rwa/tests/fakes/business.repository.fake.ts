/**
 * In-memory fake of BusinessRepository for unit tests.
 *
 * The real repository talks to MongoDB. Tests use this fake to keep the
 * service layer isolated: no database, no network, deterministic results.
 * The public API mirrors src/repositories/business.repository.ts, and every
 * method is wrapped in bun:test mock() so interactions can be asserted.
 */
import { mock } from 'bun:test';
import { Types } from 'mongoose';
import { AppError } from '@shared/errors/app-errors';

/** Mirrors the repository $set: the reclaim time is frozen at reservation time. */
const GRACE_SECONDS = 300;
const availableAtOf = (expired?: number | null) =>
  expired === undefined || expired === null ? 0 : expired + GRACE_SECONDS;

export type FakeBusinessDoc = {
  _id: Types.ObjectId;
  ownerId: string;
  ownerType: string;
  ownerWallet?: string;
  deployerWallet?: string;
  chainId: string;
  name: string;
  tokenAddress?: string;
  description: string;
  tags: string[];
  riskScore?: number;
  image?: string;
  fileId?: string;
  approvalSignaturesTaskId?: string;
  approvalSignaturesTaskExpired?: number;
  approvalSignaturesTaskAvailableAt?: number;
  createRWAFee?: string;
  deployFeeToken?: string;
  riskScoreEvaluationProcess: boolean;
  riskScoreEvaluationStartedAt: number;
  country?: string;
  businessType?: string;
  socials: { type: string; url: string }[];
  paused: boolean;
  createdAt: number;
  updatedAt: number;
};

export type CreateBusinessInput = Omit<Partial<FakeBusinessDoc>, '_id' | 'createdAt' | 'updatedAt'> &
  Pick<FakeBusinessDoc, 'ownerId' | 'ownerType' | 'name' | 'chainId'>;

export type UpdateBusinessInput = Partial<
  Pick<
    FakeBusinessDoc,
    | 'chainId'
    | 'ownerWallet'
    | 'name'
    | 'tokenAddress'
    | 'description'
    | 'tags'
    | 'image'
    | 'fileId'
    | 'riskScore'
    | 'approvalSignaturesTaskId'
    | 'approvalSignaturesTaskExpired'
    | 'approvalSignaturesTaskAvailableAt'
    | 'riskScoreEvaluationProcess'
    | 'riskScoreEvaluationStartedAt'
    | 'country'
    | 'businessType'
    | 'socials'
    | 'paused'
  >
>;

function matchesFilter(doc: Record<string, unknown>, filter: Record<string, unknown>): boolean {
  // Equality matching is enough for the filters used by tests ({ ownerId }, ...).
  return Object.entries(filter).every(([key, value]) => String(doc[key]) === String(value));
}

export function createFakeBusinessRepository() {
  const store = new Map<string, FakeBusinessDoc>();

  const notFound = (id: string) =>
    new AppError({ message: `Business ${id} not found`, statusCode: 404, code: 'NOT_FOUND' });

  const repository = {
    store,

    createBusiness: mock(async (data: CreateBusinessInput) => {
      const now = Math.floor(Date.now() / 1000);
      const doc: FakeBusinessDoc = {
        // Defaults mirror the mongoose schema defaults of BusinessEntity.
        description: '',
        tags: [],
        socials: [],
        paused: false,
        approvalSignaturesTaskExpired: 0,
        approvalSignaturesTaskAvailableAt: 0,
        riskScoreEvaluationProcess: false,
        riskScoreEvaluationStartedAt: 0,
        ...data,
        _id: new Types.ObjectId(),
        createdAt: now,
        updatedAt: now,
      };
      store.set(doc._id.toString(), doc);
      return doc;
    }),

    updateBusiness: mock(async (id: string, data: UpdateBusinessInput) => {
      const doc = store.get(id);
      if (!doc) throw notFound(id);

      // Spread semantics: an explicit `undefined` in `data` sets the key to
      // undefined in the fake (mongoose itself may ignore undefined update
      // keys; tests assert the forwarded call arguments for such flows).
      // `expired` moves the stored cooldown with it, exactly like reserveApprovalSignatures.
      const next: FakeBusinessDoc = {
        ...doc,
        ...data,
        ...(data.approvalSignaturesTaskExpired !== undefined &&
        data.approvalSignaturesTaskAvailableAt === undefined
          ? { approvalSignaturesTaskAvailableAt: availableAtOf(data.approvalSignaturesTaskExpired) }
          : {}),
        updatedAt: Math.floor(Date.now() / 1000),
      };
      store.set(id, next);
      return next;
    }),

    updateBusinessByTokenAddress: mock(async (tokenAddress: string, data: UpdateBusinessInput) => {
      const doc = Array.from(store.values()).find((candidate) => candidate.tokenAddress === tokenAddress);
      if (!doc) {
        throw new AppError({
          message: `Business with token address ${tokenAddress} not found`,
          statusCode: 404,
          code: 'NOT_FOUND',
        });
      }

      const next: FakeBusinessDoc = { ...doc, ...data, updatedAt: Math.floor(Date.now() / 1000) };
      store.set(doc._id.toString(), next);
      return next;
    }),

    findById: mock(async (id: string) => {
      const doc = store.get(id);
      if (!doc) throw notFound(id);

      return doc;
    }),

    reserveApprovalSignatures: mock(
      async (
        id: string,
        data: {
          taskId: string;
          expired: number;
          createRWAFee: string;
          deployFeeToken: string;
          deployerWallet: string;
          ownerWallet: string;
        },
      ) => {
        const doc = store.get(id);
        if (!doc) throw notFound(id);

        // Mirrors the mongoose filter: the CAS compares the stored cooldown
        // (expired + grace, frozen at reservation time), and a deployed business
        // is never claimable.
        const now = Math.floor(Date.now() / 1000);
        const free = (doc.approvalSignaturesTaskAvailableAt ?? 0) <= now;
        if (doc.tokenAddress !== undefined || !free) {
          throw new AppError({
            message: `Business ${id} already has an active approval signatures task`,
            statusCode: 409,
            code: 'APPROVAL_ALREADY_PENDING',
          });
        }

        const next: FakeBusinessDoc = {
          ...doc,
          approvalSignaturesTaskId: data.taskId,
          approvalSignaturesTaskExpired: data.expired,
          approvalSignaturesTaskAvailableAt: availableAtOf(data.expired),
          createRWAFee: data.createRWAFee,
          deployFeeToken: data.deployFeeToken,
          deployerWallet: data.deployerWallet,
          ownerWallet: data.ownerWallet,
          updatedAt: now,
        };
        store.set(id, next);
        return next;
      },
    ),

    saveApprovalSignaturesTaskId: mock(async (id: string, expired: number, taskId: string) => {
      const doc = store.get(id);
      if (!doc) throw notFound(id);

      if (doc.approvalSignaturesTaskExpired !== expired) {
        throw new AppError({
          message: `Business ${id} approval signatures reservation is no longer held`,
          statusCode: 409,
          code: 'APPROVAL_RESERVATION_LOST',
        });
      }

      const next: FakeBusinessDoc = {
        ...doc,
        approvalSignaturesTaskId: taskId,
        updatedAt: Math.floor(Date.now() / 1000),
      };
      store.set(id, next);
      return next;
    }),

    findAll: mock(
      async (
        filter: Record<string, unknown> = {},
        _sort: Record<string, 'asc' | 'desc'> = { createdAt: 'asc' },
        limit = 100,
        offset = 0,
      ) => {
        return Array.from(store.values())
          .filter((doc) => matchesFilter(doc, filter))
          .slice(offset, offset + limit);
      },
    ),
  };

  return repository;
}

export type FakeBusinessRepository = ReturnType<typeof createFakeBusinessRepository>;
