/**
 * In-memory fakes of the validators-pool repositories.
 */
import { mock } from 'bun:test';
import { Types } from 'mongoose';

const now = () => Math.floor(Date.now() / 1000);

/* ------------------------------------------------------------ validationTask */

export type FakeValidationTaskDoc = {
  _id: string;
  method: string;
  target: string;
  ownerId: string;
  ownerType: string;
  requiredSignatures: number;
  expired: number;
  createdAt: number;
  updatedAt: number;
};

export type SeedValidationTaskInput = Pick<
  FakeValidationTaskDoc,
  'method' | 'target' | 'ownerId' | 'ownerType' | 'requiredSignatures' | 'expired'
> & { _id?: string; createdAt?: number; updatedAt?: number };

export function createFakeValidationTaskRepository() {
  const store = new Map<string, FakeValidationTaskDoc>();

  const seed = (input: SeedValidationTaskInput): FakeValidationTaskDoc => {
    const timestamp = now();
    const doc: FakeValidationTaskDoc = {
      _id: input._id ?? new Types.ObjectId().toString(),
      method: input.method,
      target: input.target,
      ownerId: input.ownerId,
      ownerType: input.ownerType,
      requiredSignatures: input.requiredSignatures,
      expired: input.expired,
      createdAt: input.createdAt ?? timestamp,
      updatedAt: input.updatedAt ?? timestamp,
    };
    store.set(doc._id, doc);
    return doc;
  };

  return {
    store,
    seed,

    /**
     * Mirrors the repository's findOneAndUpdate({_id}, {$setOnInsert}, {upsert: true}):
     * a repeated message with the same id keeps the stored row untouched.
     */
    upsert: mock(
      async (
        data: Pick<FakeValidationTaskDoc, 'method' | 'target' | 'ownerId' | 'ownerType' | 'requiredSignatures' | 'expired'> & {
          _id: string;
        },
      ) => {
        const existing = store.get(data._id);
        if (existing) return existing;

        return seed(data);
      },
    ),

    findById: mock(async (id: string) => store.get(id) ?? null),
  };
}

export type FakeValidationTaskRepository = ReturnType<typeof createFakeValidationTaskRepository>;

/* ------------------------------------------------------- validationSignature */

export type FakeValidationSignatureDoc = {
  _id: Types.ObjectId;
  taskId: string;
  validator: string;
  hash: string;
  signature: string;
  createdAt: number;
  updatedAt: number;
};

export type SeedValidationSignatureInput = Pick<
  FakeValidationSignatureDoc,
  'taskId' | 'validator' | 'hash' | 'signature'
>;

export function createFakeValidationSignatureRepository() {
  const store: FakeValidationSignatureDoc[] = [];
  const key = (taskId: string, validator: string) => `${taskId}:${validator}`;

  const seed = (input: SeedValidationSignatureInput): FakeValidationSignatureDoc => {
    const timestamp = now();
    const doc: FakeValidationSignatureDoc = {
      _id: new Types.ObjectId(),
      taskId: input.taskId,
      validator: input.validator,
      hash: input.hash,
      signature: input.signature,
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    store.push(doc);
    return doc;
  };

  return {
    store,
    seed,

    /**
     * Mirrors the unique index {taskId, validator}: a duplicate response throws a
     * driver-shaped 11000 error, exactly like the real insert would.
     */
    create: mock(async (data: SeedValidationSignatureInput) => {
      if (store.some((doc) => key(doc.taskId, doc.validator) === key(data.taskId, data.validator))) {
        throw Object.assign(new Error('E11000 duplicate key error'), { code: 11000 });
      }

      return seed(data);
    }),

    findByTaskId: mock(async (taskId: string) =>
      store.filter((doc) => doc.taskId === taskId).sort((a, b) => a.createdAt - b.createdAt),
    ),

    countByTaskId: mock(async (taskId: string) => store.filter((doc) => doc.taskId === taskId).length),
  };
}

export type FakeValidationSignatureRepository = ReturnType<typeof createFakeValidationSignatureRepository>;
