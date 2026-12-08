/**
 * In-memory fakes of the inbox/outbox repositories and the RabbitMQ client.
 *
 * The outbox repository records every queued message instead of writing to
 * Mongo; the client reports the validation exchange as registered so the real
 * OutboxPublisherService can be used in the component tests unchanged.
 */
import { mock } from 'bun:test';

export function createFakeOutboxPublisherMessageRepository() {
  return {
    create: mock(async (doc: Record<string, unknown>) => ({ _id: 'outbox-1', ...doc })),
    releaseSending: mock(async (_exchange: string) => 0),
    markSent: mock(async (_id: unknown) => undefined),
    release: mock(async (_id: unknown) => undefined),
    claimNext: mock(async (_exchange: string) => null),
  };
}

export function createFakeRabbitMQClient() {
  return {
    getValidationExchange: () => 'validate.exchange',
    isExchangeRegistered: (_exchange: string) => true,
  };
}

export type FakeOutboxPublisherMessageRepository = ReturnType<typeof createFakeOutboxPublisherMessageRepository>;
export type FakeRabbitMQClient = ReturnType<typeof createFakeRabbitMQClient>;
