/**
 * In-memory fakes for the validator unit tests.
 */
import { mock } from 'bun:test';
import { Types } from 'mongoose';

const now = () => Math.floor(Date.now() / 1000);

/* ---------------------------------------------------------- validationRecord */

export type FakeValidationRecordDoc = {
  _id: Types.ObjectId;
  taskId: string;
  method: string;
  target: string;
  validator: string;
  hash: string;
  signature: string;
  createdAt: number;
  updatedAt: number;
};

export function createFakeValidationRecordRepository() {
  const store: FakeValidationRecordDoc[] = [];

  return {
    store,

    /** Mirrors the unique index {taskId, validator}: a duplicate insert throws 11000. */
    create: mock(
      async (data: Pick<FakeValidationRecordDoc, 'taskId' | 'method' | 'target' | 'validator' | 'hash' | 'signature'>) => {
        if (store.some((doc) => doc.taskId === data.taskId && doc.validator === data.validator)) {
          throw Object.assign(new Error('E11000 duplicate key error'), { code: 11000 });
        }

        const timestamp = now();
        const doc: FakeValidationRecordDoc = { _id: new Types.ObjectId(), ...data, createdAt: timestamp, updatedAt: timestamp };
        store.push(doc);
        return doc;
      },
    ),
  };
}

export type FakeValidationRecordRepository = ReturnType<typeof createFakeValidationRecordRepository>;

/* --------------------------------------------------------------- eden clients */

/** Eden-treaty envelope: { data, error } — the shape both clients resolve to. */
export function edenOk<T>(data: T) {
  return { data, error: null };
}

export function edenError(status: number, code: string, message: string) {
  return { data: null, error: { status, value: { error: { code, message } } } };
}

/** RWA client: getBusiness / getPool, both POSTed with { id }. */
export function createFakeRwaClient() {
  return {
    getBusiness: { post: mock(async (_body: { id: string }): Promise<any> => edenOk(undefined)) },
    getPool: { post: mock(async (_body: { id: string }): Promise<any> => edenOk(undefined)) },
  };
}

export type FakeRwaClient = ReturnType<typeof createFakeRwaClient>;

/** Loyalty client: getReferrerBalances, POSTed with { filter: { _id } }. */
export function createFakeLoyaltyClient() {
  return {
    getReferrerBalances: { post: mock(async (_body: { filter: { _id: string } }): Promise<any> => edenOk([])) },
  };
}

export type FakeLoyaltyClient = ReturnType<typeof createFakeLoyaltyClient>;

/** OutboxPublisherService fake: records publish() calls, owns a rabbitClient stub. */
export function createFakeOutboxPublisher() {
  return {
    rabbitClient: {
      getValidationExchange: () => 'validate.exchange',
      isExchangeRegistered: (_exchange: string) => true,
    },

    publish: mock(
      async (_exchange: string, _routingKey: string, _payload: unknown, _messageId: string): Promise<void> => {},
    ),
  };
}

export type FakeOutboxPublisher = ReturnType<typeof createFakeOutboxPublisher>;
