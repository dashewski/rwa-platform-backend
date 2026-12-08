/**
 * Contract test for the validator client: exchange, queue policy and the inbox
 * routing table must describe the same set of events.
 */
import { describe, expect, test } from 'bun:test';
import { RabbitMQClient } from '../src/clients/rabbitmq.client';
import { InboxConsumerDaemon } from '../src/daemons/inboxConsumer.daemon';
import { OutboxPublisherDaemon } from '../src/daemons/outboxPublisher.daemon';

type RoutingEntry = { prefetch: number; isSync: boolean; handlers: Record<string, unknown> };

const VALIDATOR_NAME = 'validator1';
const client = new RabbitMQClient('amqp://guest:***@localhost:5672', VALIDATOR_NAME);
const topology = client.getTopologyDefinition();
const daemon = new InboxConsumerDaemon(client as never, {} as never, {} as never);
const routing = (daemon as unknown as { eventRouting: Record<string, RoutingEntry> }).eventRouting;

const QUEUE = `validate.requests.${VALIDATOR_NAME}`;
const EXCHANGE = 'validate.exchange';

describe('validator RabbitMQ topology', () => {
  test('declares one exchange and one queue named after the validator', () => {
    expect(Object.keys(topology.exchanges)).toEqual([EXCHANGE]);
    expect(topology.exchanges[EXCHANGE]).toEqual({
      type: 'direct',
      options: { durable: true },
      allowUnrouted: false,
    });

    expect(Object.keys(topology.queues)).toEqual([QUEUE]);
    expect(client.getValidationRequestsQueue()).toBe(QUEUE);
  });

  test('the queue consumes `task` from the validation exchange and nothing else', () => {
    expect(topology.queues[QUEUE].bindings[EXCHANGE]).toEqual(['task']);
  });

  test('every bound routing key has exactly one handler and vice versa', () => {
    expect(Object.keys(routing[QUEUE].handlers)).toEqual([...topology.queues[QUEUE].bindings[EXCHANGE]]);
  });

  test('the queue is durably retried and parked after three cycles', () => {
    expect(topology.queues[QUEUE]).toMatchObject({
      options: { durable: true },
      deferAfterAttempts: 3,
      parkAfterCycles: 3,
    });
  });

  test('the queue is consumed in parallel with prefetch 5', () => {
    expect(routing[QUEUE]).toMatchObject({ prefetch: 5, isSync: false });
  });

  test('the validator publishes `response` back to the same exchange', () => {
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

  test('each validator name produces its own queue, so three instances never share one', () => {
    const names = ['validator-1', 'validator-2', 'validator-3'];
    const queues = names.map((name) => new RabbitMQClient('amqp://placeholder', name).getValidationRequestsQueue());

    expect(new Set(queues).size).toBe(3);
    expect(queues).toEqual(['validate.requests.validator-1', 'validate.requests.validator-2', 'validate.requests.validator-3']);
  });
});
