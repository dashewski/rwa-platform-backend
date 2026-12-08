/**
 * Unit tests for the validator InboxConsumerDaemon — routing only.
 *
 * The daemon extends the shared BaseInboxConsumerDaemon: it declares the
 * `validate.requests.<validator>` queue, the prefetch and the routing table that
 * maps a single `task` event onto ValidationService.validate(). The RabbitMQ
 * client, the consumer service and the validation service are fakes.
 */
import { beforeEach, describe, expect, mock, test } from 'bun:test';
import type { ConsumeMessage } from 'amqplib';
import { InboxConsumerDaemon } from '../src/daemons/inboxConsumer.daemon';
import type { RabbitMQClient } from '../src/clients/rabbitmq.client';
import type { InboxConsumerService } from '@shared/inbox-consumer';
import type { ValidationService } from '../src/services/validation.service';

const VALIDATOR_NAME = 'validator1';
const QUEUE = `validate.requests.${VALIDATOR_NAME}`;

const TASK_PAYLOAD = {
  taskId: 'task-1',
  method: 'DEPLOY_BUSINESS',
  target: 'business-1',
  expired: 1_700_100_000,
};

function makeMessage(body: unknown, options: { routingKey?: string; raw?: string; messageId?: string } = {}): ConsumeMessage {
  return {
    content: Buffer.from(options.raw ?? JSON.stringify(body)),
    fields: {
      routingKey: options.routingKey ?? 'task',
      redelivered: false,
      deliveryTag: 1,
      exchange: 'validate.exchange',
      consumerTag: 'ctag',
    },
    properties: { messageId: options.messageId ?? 'task-1' },
  } as unknown as ConsumeMessage;
}

/** RabbitMQ client stub: keeps the callback consume() was given. */
function createFakeRabbitClient() {
  const state = {
    consumed: [] as Array<{ queue: string; options: unknown }>,
    acked: [] as ConsumeMessage[],
    nacked: [] as Array<{ message: ConsumeMessage; requeue: boolean }>,
    cancelled: [] as string[],
    parked: [] as Array<{ queue: string; payload: unknown }>,
    deferAfterAttempts: Number.POSITIVE_INFINITY,
    parkAfterCycles: Number.POSITIVE_INFINITY,
    connected: true,
    handler: undefined as ((message: ConsumeMessage | null) => Promise<void>) | undefined,
  };

  const client = {
    state,

    getValidationExchange: () => 'validate.exchange',
    getValidationRequestsQueue: () => QUEUE,

    park: mock(async (queue: string, payload: unknown, _options?: { messageId?: string }) => {
      state.parked.push({ queue, payload });
    }),

    getQueueDeferAfterAttempts: mock(() => state.deferAfterAttempts),
    getQueueParkAfterCycles: mock(() => state.parkAfterCycles),

    consume: mock(async (queue: string, handler: (message: ConsumeMessage | null) => Promise<void>, options: unknown) => {
      state.consumed.push({ queue, options });
      state.handler = handler;
      return `ctag-${queue}`;
    }),

    cancelConsumer: mock(async (consumerTag: string) => {
      state.cancelled.push(consumerTag);
    }),

    ack: mock(async (message: ConsumeMessage) => {
      state.acked.push(message);
    }),

    nack: mock(async (message: ConsumeMessage, requeue = true) => {
      state.nacked.push({ message, requeue });
    }),

    isConnected: mock(() => state.connected),
  };

  return client;
}

/** Consumer service stub: owns only the dedup marker, exactly like the real service. */
function createFakeConsumerService() {
  const state = { markers: new Set<string>(), commits: [] as string[] };

  return {
    state,

    commit: mock(async (messageId: string): Promise<void> => {
      state.commits.push(messageId);
      state.markers.add(messageId);
    }),

    isCommitted: mock(async (messageId: string): Promise<boolean> => state.markers.has(messageId)),
  };
}

function createFakeValidationService() {
  return {
    // The real validate() ends by committing the inbox marker; the base daemon
    // rejects a handler that returns without committing, so the fake commits too.
    validate: mock(async (_task: unknown, commitInbox: () => Promise<void>) => {
      await commitInbox();
    }),
    getValidatorAddress: mock(() => '0xValidator1'),
  };
}

describe('validator InboxConsumerDaemon (unit, fakes for client / consumer service / service)', () => {
  let rabbit: ReturnType<typeof createFakeRabbitClient>;
  let consumerService: ReturnType<typeof createFakeConsumerService>;
  let service: ReturnType<typeof createFakeValidationService>;
  let daemon: InboxConsumerDaemon;

  beforeEach(() => {
    rabbit = createFakeRabbitClient();
    consumerService = createFakeConsumerService();
    service = createFakeValidationService();
    daemon = new InboxConsumerDaemon(
      rabbit as unknown as RabbitMQClient,
      consumerService as unknown as InboxConsumerService,
      service as unknown as ValidationService,
    );
  });

  /** Polls until the in-flight message is acked or nacked (the queue is isSync: false). */
  async function settle(timeoutMs = 2_000): Promise<void> {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      if (rabbit.state.acked.length > 0 || rabbit.state.nacked.length > 0) return;
      await Bun.sleep(5);
    }
    throw new Error('the delivery never reached a terminal state');
  }

  async function deliver(message: ConsumeMessage): Promise<void> {
    const handler = rabbit.state.handler;
    if (!handler) throw new Error(`the daemon never subscribed to ${QUEUE}`);
    await handler(message);
    await settle();
  }

  test('subscribes to the validator-named queue with prefetch 5', async () => {
    await daemon.initialize();

    expect(rabbit.state.consumed).toEqual([{ queue: QUEUE, options: { prefetch: 5 } }]);
  });

  test('`task` is routed to validate() with the decoded payload and a commit closure', async () => {
    await daemon.initialize();

    await deliver(makeMessage(TASK_PAYLOAD));

    expect(service.validate).toHaveBeenCalledTimes(1);
    expect(service.validate).toHaveBeenCalledWith(TASK_PAYLOAD, expect.any(Function));
  });

  test('a successful delivery is acked and nothing is requeued', async () => {
    await daemon.initialize();

    await deliver(makeMessage(TASK_PAYLOAD));

    expect(rabbit.state.acked).toHaveLength(1);
    expect(rabbit.state.nacked).toHaveLength(0);
    expect(rabbit.state.cancelled).toEqual([]);
  });

  test('an unknown routing key never reaches the service', async () => {
    await daemon.initialize();

    await deliver(makeMessage(TASK_PAYLOAD, { routingKey: 'response' }));

    expect(service.validate).toHaveBeenCalledTimes(0);
    expect(rabbit.state.acked).toHaveLength(1);
  });

  test('a validation failure is not swallowed: the delivery is deferred to the retry queue', async () => {
    rabbit.state.deferAfterAttempts = 1;
    await daemon.initialize();
    service.validate.mockRejectedValueOnce(new Error('signing failed'));

    await deliver(makeMessage(TASK_PAYLOAD));

    expect(rabbit.state.nacked).toHaveLength(1);
    expect(rabbit.state.nacked[0].requeue).toBe(false);
    expect(rabbit.state.acked).toHaveLength(0);
    expect(rabbit.state.cancelled).toEqual([]);
  });

  test('a malformed payload fails the delivery instead of silently dropping it', async () => {
    rabbit.state.deferAfterAttempts = 1;
    await daemon.initialize();

    await deliver(makeMessage({}, { raw: '{"taskId":' }));

    expect(service.validate).toHaveBeenCalledTimes(0);
    expect(rabbit.state.nacked).toHaveLength(1);
    expect(rabbit.state.acked).toHaveLength(0);
  });

  test('stop cancels the consumer while the connection is alive', async () => {
    await daemon.initialize();

    await daemon.stop();

    expect(rabbit.state.cancelled).toEqual([`ctag-${QUEUE}`]);
  });

  test('stop without a connection cancels nothing', async () => {
    await daemon.initialize();
    rabbit.state.connected = false;

    await daemon.stop();

    expect(rabbit.state.cancelled).toEqual([]);
  });
});
