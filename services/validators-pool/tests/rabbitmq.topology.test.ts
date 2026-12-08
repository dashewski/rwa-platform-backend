/**
 * Contract test for the validators-pool clients: bindings, queue policy and the
 * inbox routing table must describe the same set of events.
 */
import { describe, expect, test } from 'bun:test';
import { RabbitMQClient } from '../src/clients/rabbitmq.client';
import { InboxConsumerDaemon } from '../src/daemons/inboxConsumer.daemon';
import { OutboxPublisherDaemon } from '../src/daemons/outboxPublisher.daemon';

type RoutingEntry = { prefetch: number; isSync: boolean; handlers: Record<string, unknown> };

const client = new RabbitMQClient('amqp://guest:***@localhost:5672');
const topology = client.getTopologyDefinition();
const daemon = new InboxConsumerDaemon(client as never, {} as never, {} as never);
const routing = (daemon as unknown as { eventRouting: Record<string, RoutingEntry> }).eventRouting;

const REQUESTS_QUEUE = 'validate.requests';
const RESPONSES_QUEUE = 'validate.responses';
const EXCHANGE = 'validate.exchange';

describe('validators-pool RabbitMQ topology', () => {
  test('declares one exchange and two queues', () => {
    expect(Object.keys(topology.exchanges)).toEqual([EXCHANGE]);
    expect(topology.exchanges[EXCHANGE]).toEqual({
      type: 'direct',
      options: { durable: true },
      allowUnrouted: false,
    });

    expect(Object.keys(topology.queues).sort()).toEqual([REQUESTS_QUEUE, RESPONSES_QUEUE]);
  });

  test('the pool consumes `create` and `response`, and nothing else', () => {
    expect(topology.queues[REQUESTS_QUEUE].bindings[EXCHANGE]).toEqual(['create']);
    expect(topology.queues[RESPONSES_QUEUE].bindings[EXCHANGE]).toEqual(['response']);
  });

  test('every bound routing key has exactly one handler and vice versa', () => {
    const boundKeys = [
      ...topology.queues[REQUESTS_QUEUE].bindings[EXCHANGE],
      ...topology.queues[RESPONSES_QUEUE].bindings[EXCHANGE],
    ].sort();

    const handledKeys = [
      ...Object.keys(routing[REQUESTS_QUEUE].handlers),
      ...Object.keys(routing[RESPONSES_QUEUE].handlers),
    ].sort();

    expect(handledKeys).toEqual(boundKeys);
  });

  test('both queues are durably retried and parked after three cycles', () => {
    for (const queue of [REQUESTS_QUEUE, RESPONSES_QUEUE]) {
      expect(topology.queues[queue]).toMatchObject({
        options: { durable: true },
        deferAfterAttempts: 3,
        parkAfterCycles: 3,
      });
    }
  });

  test('the queues are consumed in parallel with prefetch 5', () => {
    expect(routing[REQUESTS_QUEUE]).toMatchObject({ prefetch: 5, isSync: false });
    expect(routing[RESPONSES_QUEUE]).toMatchObject({ prefetch: 5, isSync: false });
  });

  test('the pool publishes `task` back to the same exchange', () => {
    const outbox = new OutboxPublisherDaemon({} as never, client);
    const exchanges = (outbox as unknown as { exchangesConfig: Record<string, unknown> }).exchangesConfig;

    expect(Object.keys(exchanges)).toEqual([EXCHANGE]);
    expect(exchanges[EXCHANGE]).toMatchObject({
      isSync: false,
      concurrency: 5,
      maxAttempts: 5,
      retryDelaySeconds: 30,
    });
  });
});
