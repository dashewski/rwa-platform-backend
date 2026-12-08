/**
 * Unit tests for the validators-pool InboxConsumerDaemon — routing only.
 *
 * The daemon extends the shared BaseInboxConsumerDaemon: it declares the
 * `validate.requests` and `validate.responses` queues, the prefetch and the
 * routing table that maps `create` / `response` onto ValidationTasksService
 * methods. The RabbitMQ client and the consumer service are fakes.
 */
import { beforeEach, describe, expect, mock, test } from 'bun:test';
import type { ConsumeMessage } from 'amqplib';
import { InboxConsumerDaemon } from '../src/daemons/inboxConsumer.daemon';
import type { RabbitMQClient } from '../src/clients/rabbitmq.client';
import type { InboxConsumerService } from '@shared/inbox-consumer';
import type { ValidationTasksService } from '../src/services/validationTasks.service';

const REQUESTS_QUEUE = 'validate.requests';
const RESPONSES_QUEUE = 'validate.responses';

function makeMessage(routingKey: string, body: unknown, options: { raw?: string; messageId?: string } = {}): ConsumeMessage {
  return {
    content: Buffer.from(options.raw ?? JSON.stringify(body)),
    fields: { routingKey, redelivered: false, deliveryTag: 1, exchange: 'validate.exchange', consumerTag: 'ctag' },
    properties: { messageId: options.messageId ?? 'task-1' },
  } as unknown as ConsumeMessage;
}

/** RabbitMQ client stub: keeps the callback consume() was given, per queue. */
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
    handlers: new Map<string, (message: ConsumeMessage | null) => Promise<void>>(),
  };

  const client = {
    state,

    getValidationExchange: () => 'validate.exchange',
    getValidationRequestsQueue: () => REQUESTS_QUEUE,
    getValidationResponsesQueue: () => RESPONSES_QUEUE,

    park: mock(async (queue: string, payload: unknown, _options?: { messageId?: string }) => {
      state.parked.push({ queue, payload });
    }),

    getQueueDeferAfterAttempts: mock(() => state.deferAfterAttempts),
    getQueueParkAfterCycles: mock(() => state.parkAfterCycles),

    consume: mock(
      async (queue: string, handler: (message: ConsumeMessage | null) => Promise<void>, options: unknown) => {
        state.consumed.push({ queue, options });
        state.handlers.set(queue, handler);
        return `ctag-${queue}`;
      },
    ),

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

function createFakeValidationTasksService() {
  return {
    // Every real handler ends by committing the inbox marker; the base daemon
    // rejects a handler that returns without committing, so the fake commits too.
    createTask: mock(async (_data: unknown, commitInbox: () => Promise<void>) => {
      await commitInbox();
    }),
    addSignature: mock(async (_data: unknown, commitInbox: () => Promise<void>) => {
      await commitInbox();
    }),
    getTask: mock(async (_taskId: string) => ({})),
  };
}

const CREATE_PAYLOAD = {
  taskId: 'task-1',
  method: 'DEPLOY_BUSINESS',
  target: 'business-1',
  ownerId: 'owner-1',
  ownerType: 'business',
  requiredSignatures: 3,
  expired: 1_700_086_400,
};

const RESPONSE_PAYLOAD = {
  taskId: 'task-1',
  validator: '0xValidator1',
  hash: '0xhash',
  signature: '0xsig',
};

describe('validators-pool InboxConsumerDaemon (unit, fakes for client / consumer service / service)', () => {
  let rabbit: ReturnType<typeof createFakeRabbitClient>;
  let consumerService: ReturnType<typeof createFakeConsumerService>;
  let service: ReturnType<typeof createFakeValidationTasksService>;
  let daemon: InboxConsumerDaemon;

  beforeEach(() => {
    rabbit = createFakeRabbitClient();
    consumerService = createFakeConsumerService();
    service = createFakeValidationTasksService();
    daemon = new InboxConsumerDaemon(
      rabbit as unknown as RabbitMQClient,
      consumerService as unknown as InboxConsumerService,
      service as unknown as ValidationTasksService,
    );
  });

  async function deliver(queue: string, message: ConsumeMessage): Promise<void> {
    const handler = rabbit.state.handlers.get(queue);
    if (!handler) throw new Error(`the daemon never subscribed to ${queue}`);
    await handler(message);
    // Both queues are isSync: false, so the base daemon fires the delivery and
    // returns at once; wait until the message reaches a terminal state.
    await settle();
  }

  /** Polls until the in-flight message is acked or nacked. */
  async function settle(timeoutMs = 2_000): Promise<void> {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      if (rabbit.state.acked.length > 0 || rabbit.state.nacked.length > 0) return;
      await Bun.sleep(5);
    }
    throw new Error('the delivery never reached a terminal state');
  }

  test('subscribes to both queues, with prefetch 5', async () => {
    await daemon.initialize();

    expect(rabbit.state.consumed).toEqual([
      { queue: REQUESTS_QUEUE, options: { prefetch: 5 } },
      { queue: RESPONSES_QUEUE, options: { prefetch: 5 } },
    ]);
  });

  test('`create` is routed to createTask with the decoded payload and the commit closure', async () => {
    await daemon.initialize();

    await deliver(REQUESTS_QUEUE, makeMessage('create', CREATE_PAYLOAD));

    expect(service.createTask).toHaveBeenCalledTimes(1);
    expect(service.createTask).toHaveBeenCalledWith(CREATE_PAYLOAD, expect.any(Function));
    expect(service.addSignature).toHaveBeenCalledTimes(0);
  });

  test('`response` is routed to addSignature, not to createTask', async () => {
    await daemon.initialize();

    await deliver(RESPONSES_QUEUE, makeMessage('response', RESPONSE_PAYLOAD));

    expect(service.addSignature).toHaveBeenCalledTimes(1);
    expect(service.addSignature).toHaveBeenCalledWith(RESPONSE_PAYLOAD, expect.any(Function));
    expect(service.createTask).toHaveBeenCalledTimes(0);
  });

  test('an unknown routing key never reaches the service', async () => {
    await daemon.initialize();

    await deliver(REQUESTS_QUEUE, makeMessage('task', CREATE_PAYLOAD));

    expect(service.createTask).toHaveBeenCalledTimes(0);
    expect(service.addSignature).toHaveBeenCalledTimes(0);
    // The message is acked and dropped by the current daemon behaviour.
    expect(rabbit.state.acked).toHaveLength(1);
  });

  test('a successful delivery is acked and nothing is requeued', async () => {
    await daemon.initialize();

    await deliver(REQUESTS_QUEUE, makeMessage('create', CREATE_PAYLOAD));

    expect(rabbit.state.acked).toHaveLength(1);
    expect(rabbit.state.nacked).toHaveLength(0);
    expect(rabbit.state.cancelled).toEqual([]);
  });

  test('a service failure is not swallowed: the delivery is deferred to the retry queue', async () => {
    rabbit.state.deferAfterAttempts = 1;
    await daemon.initialize();
    service.createTask.mockRejectedValueOnce(new Error('mongo is down'));

    await deliver(REQUESTS_QUEUE, makeMessage('create', CREATE_PAYLOAD));

    expect(rabbit.state.nacked).toHaveLength(1);
    expect(rabbit.state.nacked[0].requeue).toBe(false);
    expect(rabbit.state.acked).toHaveLength(0);
    expect(rabbit.state.cancelled).toEqual([]);
  });

  test('a malformed payload fails the delivery instead of silently dropping the message', async () => {
    rabbit.state.deferAfterAttempts = 1;
    await daemon.initialize();

    await deliver(REQUESTS_QUEUE, makeMessage('create', {}, { raw: '{"taskId":' }));

    expect(service.createTask).toHaveBeenCalledTimes(0);
    expect(rabbit.state.nacked).toHaveLength(1);
    expect(rabbit.state.acked).toHaveLength(0);
  });

  test('stop cancels both consumers while the connection is alive', async () => {
    await daemon.initialize();

    await daemon.stop();

    expect(rabbit.state.cancelled.sort()).toEqual([`ctag-${REQUESTS_QUEUE}`, `ctag-${RESPONSES_QUEUE}`].sort());
  });

  test('stop without a connection cancels nothing', async () => {
    await daemon.initialize();
    rabbit.state.connected = false;

    await daemon.stop();

    expect(rabbit.state.cancelled).toEqual([]);
  });
});
