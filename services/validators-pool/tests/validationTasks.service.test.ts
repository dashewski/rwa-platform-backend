/**
 * Unit tests for ValidationTasksService.
 *
 * Scope: the service layer only. Both repositories are replaced with in-memory
 * fakes (tests/fakes/repositories.fake.ts) and the outbox publisher with a fake,
 * so these tests need no database, no broker and no network.
 * Run with `bun test` from services/validators-pool.
 */
import { beforeEach, describe, expect, mock, test } from 'bun:test';
import mongoose from 'mongoose';
import { ValidationTasksService } from '../src/services/validationTasks.service';
import type { ValidationTaskRepository } from '../src/repositories/validationTask.repository';
import type { ValidationSignatureRepository } from '../src/repositories/validationSignature.repository';
import {
  createFakeValidationTaskRepository,
  createFakeValidationSignatureRepository,
  type FakeValidationTaskRepository,
  type FakeValidationSignatureRepository,
} from './fakes/repositories.fake';
import { createFakeOutboxPublisher, type FakeOutboxPublisher } from './fakes/outbox-publisher.fake';

const EXCHANGE = 'validate.exchange';
const OWNER_ID = 'owner-1';
const OWNER_TYPE = 'business';
const TARGET = 'business-1';

function createPayload(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    taskId: 'task-1',
    method: 'DEPLOY_BUSINESS',
    target: TARGET,
    ownerId: OWNER_ID,
    ownerType: OWNER_TYPE,
    requiredSignatures: 3,
    expired: Math.floor(Date.now() / 1000) + 3600,
    ...overrides,
  } as {
    taskId: string;
    method: string;
    target: string;
    ownerId: string;
    ownerType: string;
    requiredSignatures: number;
    expired: number;
  };
}

describe('ValidationTasksService (unit, fake repositories and clients)', () => {
  let tasks: FakeValidationTaskRepository;
  let signatures: FakeValidationSignatureRepository;
  let outbox: FakeOutboxPublisher;
  let service: ValidationTasksService;
  let commitInbox: ReturnType<typeof mock<() => Promise<void>>>;

  beforeEach(() => {
    tasks = createFakeValidationTaskRepository();
    signatures = createFakeValidationSignatureRepository();
    outbox = createFakeOutboxPublisher();
    commitInbox = mock(async (): Promise<void> => undefined);

    // The service writes its rows (and the inbox marker) in one transaction.
    (mongoose.connection as unknown as { transaction: unknown }).transaction = async <T>(
      fn: () => Promise<T>,
    ): Promise<T> => fn();

    service = new ValidationTasksService(
      tasks as unknown as ValidationTaskRepository,
      signatures as unknown as ValidationSignatureRepository,
      outbox as never,
    );
  });

  /* ------------------------------------------------ createTask: the `create` path */

  describe('createTask', () => {
    test('stores the task under the id the owner supplied and queues one `task` message', async () => {
      const payload = createPayload();

      await service.createTask(payload, commitInbox);

      const stored = tasks.store.get(payload.taskId)!;
      expect(stored).toMatchObject({
        _id: payload.taskId,
        method: payload.method,
        target: payload.target,
        ownerId: payload.ownerId,
        ownerType: payload.ownerType,
        requiredSignatures: payload.requiredSignatures,
        expired: payload.expired,
      });

      expect(outbox.publish).toHaveBeenCalledTimes(1);
      const [exchange, routingKey, body, messageId] = outbox.publish.mock.calls[0] as [string, string, any, string];
      expect(exchange).toBe(EXCHANGE);
      expect(routingKey).toBe('task');
      expect(messageId).toBe(payload.taskId);
      expect(body).toEqual({
        taskId: payload.taskId,
        method: payload.method,
        target: payload.target,
        expired: payload.expired,
      });

      expect(commitInbox).toHaveBeenCalledTimes(1);
    });

    test('a repeated `create` with the same taskId does not create a second row', async () => {
      const payload = createPayload();

      await service.createTask(payload, commitInbox);
      await service.createTask({ ...payload, ownerId: 'someone-else' }, commitInbox);

      expect(tasks.store.size).toBe(1);
      // $setOnInsert semantics: the stored row keeps the first values.
      expect(tasks.store.get(payload.taskId)!.ownerId).toBe(OWNER_ID);
    });

    test('an expired `create` is accepted and dropped: no row, no `task`, but the inbox marker is committed', async () => {
      const payload = createPayload({ expired: Math.floor(Date.now() / 1000) - 60 });

      await service.createTask(payload, commitInbox);

      expect(tasks.upsert).toHaveBeenCalledTimes(0);
      expect(tasks.store.size).toBe(0);
      expect(outbox.publish).toHaveBeenCalledTimes(0);
      // Acking is the point: a late message must not be retried and parked.
      expect(commitInbox).toHaveBeenCalledTimes(1);
    });

    test('a `create` that expires exactly now is still processed (the boundary is inclusive)', async () => {
      const now = Math.floor(Date.now() / 1000);
      const payload = createPayload({ expired: now });

      await service.createTask(payload, commitInbox);

      expect(outbox.publish).toHaveBeenCalledTimes(1);
    });

    test('the transaction wraps both the row and the outbox message: one commit closure', async () => {
      const order: string[] = [];
      tasks.upsert.mockImplementationOnce(async (data) => {
        order.push('upsert');
        return { ...data, createdAt: 0, updatedAt: 0 };
      });
      outbox.publish.mockImplementationOnce(async () => {
        order.push('publish');
      });
      commitInbox.mockImplementationOnce(async () => {
        order.push('commit');
      });

      await service.createTask(createPayload(), commitInbox);

      expect(order).toEqual(['upsert', 'publish', 'commit']);
    });

    test('a failing outbox publish propagates and never commits the inbox', async () => {
      const outboxError = new Error('exchange is not registered');
      outbox.publish.mockImplementationOnce(async () => {
        throw outboxError;
      });

      await expect(service.createTask(createPayload(), commitInbox)).rejects.toBe(outboxError);

      expect(commitInbox).toHaveBeenCalledTimes(0);
    });
  });

  /* ---------------------------------------------- addSignature: the `response` path */

  describe('addSignature', () => {
    beforeEach(() => {
      tasks.seed({
        _id: 'task-1',
        method: 'DEPLOY_BUSINESS',
        target: TARGET,
        ownerId: OWNER_ID,
        ownerType: OWNER_TYPE,
        requiredSignatures: 3,
        expired: Math.floor(Date.now() / 1000) + 3600,
      });
    });

    test('stores the signature keyed by (taskId, validator) and commits the inbox', async () => {
      await service.addSignature(
        { taskId: 'task-1', validator: '0xValidator1', hash: '0xhash', signature: '0xsig' },
        commitInbox,
      );

      expect(signatures.store).toHaveLength(1);
      expect(signatures.store[0]).toMatchObject({
        taskId: 'task-1',
        validator: '0xValidator1',
        hash: '0xhash',
        signature: '0xsig',
      });
      expect(commitInbox).toHaveBeenCalledTimes(1);
    });

    test('a duplicate response from the same validator throws 11000 and does not commit the inbox', async () => {
      const response = { taskId: 'task-1', validator: '0xValidator1', hash: '0xhash', signature: '0xsig' };

      await service.addSignature(response, commitInbox);

      await expect(service.addSignature(response, commitInbox)).rejects.toMatchObject({ code: 11000 });

      expect(signatures.store).toHaveLength(1);
      // The handler has no 11000 catch: the marker is not written and the daemon
      // parks the duplicate instead of applying it twice.
      expect(commitInbox).toHaveBeenCalledTimes(1);
    });

    test('two different validators on one task are both stored', async () => {
      await service.addSignature({ taskId: 'task-1', validator: '0xA', hash: '0xh', signature: '0xs' }, commitInbox);
      await service.addSignature({ taskId: 'task-1', validator: '0xB', hash: '0xh', signature: '0xs' }, commitInbox);

      expect(signatures.store).toHaveLength(2);
    });
  });

  /* ------------------------------------------------------------- getTask: the read path */

  describe('getTask', () => {
    test('returns the task with its signatures and the completed flag computed from requiredSignatures', async () => {
      tasks.seed({
        _id: 'task-1',
        method: 'DEPLOY_POOL',
        target: 'pool-1',
        ownerId: OWNER_ID,
        ownerType: 'company',
        requiredSignatures: 2,
        expired: 1_700_000_000,
      });
      signatures.seed({ taskId: 'task-1', validator: '0xA', hash: '0xh1', signature: '0xs1' });

      const partial = await service.getTask('task-1');

      expect(partial).toMatchObject({
        id: 'task-1',
        method: 'DEPLOY_POOL',
        target: 'pool-1',
        ownerId: OWNER_ID,
        ownerType: 'company',
        requiredSignatures: 2,
        expired: 1_700_000_000,
        completed: false,
      });
      expect(partial.signatures).toEqual([{ validator: '0xA', hash: '0xh1', signature: '0xs1' }]);

      signatures.seed({ taskId: 'task-1', validator: '0xB', hash: '0xh2', signature: '0xs2' });

      const full = await service.getTask('task-1');

      expect(full.completed).toBe(true);
      expect(full.signatures).toHaveLength(2);
    });

    test('reports completed when there are more signatures than required', async () => {
      tasks.seed({
        _id: 'task-1',
        method: 'DEPLOY_BUSINESS',
        target: TARGET,
        ownerId: OWNER_ID,
        ownerType: OWNER_TYPE,
        requiredSignatures: 1,
        expired: 1_700_000_000,
      });
      signatures.seed({ taskId: 'task-1', validator: '0xA', hash: '0xh1', signature: '0xs1' });
      signatures.seed({ taskId: 'task-1', validator: '0xB', hash: '0xh2', signature: '0xs2' });

      const task = await service.getTask('task-1');

      expect(task.completed).toBe(true);
    });

    test('throws NOT_FOUND for an unknown taskId', async () => {
      await expect(service.getTask('missing')).rejects.toMatchObject({
        statusCode: 404,
        code: 'NOT_FOUND',
      });
    });

    test('the mapped task never leaks the raw document fields', async () => {
      tasks.seed({
        _id: 'task-1',
        method: 'DEPLOY_BUSINESS',
        target: TARGET,
        ownerId: OWNER_ID,
        ownerType: OWNER_TYPE,
        requiredSignatures: 3,
        expired: 1_700_000_000,
      });

      const task = await service.getTask('task-1');

      expect(task).not.toHaveProperty('_id');
      expect(task).not.toHaveProperty('createdAt');
      expect(task).not.toHaveProperty('updatedAt');
    });
  });
});
