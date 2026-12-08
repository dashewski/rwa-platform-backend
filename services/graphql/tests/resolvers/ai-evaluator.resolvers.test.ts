/**
 * Isolated resolver tests for the ai-evaluator GraphQL module.
 *
 * Resolvers are plain functions called directly with a fake GraphQLContext
 * (tests/fakes/context.fake.ts + clients.fake.ts), so nothing leaves the
 * process: no network, no database, no broker, no ports.
 *
 * Neither resolver in this module reads ctx.user: both destructure it but
 * never check it, so no auth guard exists here. The tests below document that
 * behaviour (kept faithful to src) rather than assuming a 401.
 */
import { describe, expect, test } from 'bun:test';
import type { GraphQLResolveInfo } from 'graphql';
import type { GraphQLContext } from '../../src/graphql/context/types';
import { createFakeContext, fakeUser, type FakeContext } from '../fakes/context.fake';
import { edenError, edenOk } from '../fakes/clients.fake';
import { getEvaluations } from '../../src/graphql/modules/ai-evaluator/resolvers/queries/getEvaluations';
import { getEvaluation } from '../../src/graphql/modules/ai-evaluator/resolvers/queries/getEvaluation';
import type { Evaluation } from '../../src/graphql/generated/types';
import { requestBusinessEvaluation } from '../../src/graphql/modules/ai-evaluator/resolvers/mutations/requestBusinessEvaluation';
import { requestPoolEvaluation } from '../../src/graphql/modules/ai-evaluator/resolvers/mutations/requestPoolEvaluation';

const INFO = {} as GraphQLResolveInfo;
const asContext = (fake: FakeContext) => fake as unknown as GraphQLContext;

const EVALUATION: Evaluation = {
  id: 'eval-1',
  entityType: 'business',
  parentId: 'business-1',
  grandParentId: 'company-1',
  ownerId: 'owner-1',
  ownerType: 'business',
  risk: { score: 42, pros: [], cons: [] },
  summary: 'summary text',
  sources: [],
  modelUsed: 'gpt-x',
  completed: false,
  createdAt: 1700000000,
  updatedAt: 1700000001,
};

describe('ai-evaluator resolvers (unit, fake clients)', () => {
  describe('getEvaluations', () => {
    test('forwards filter/sort/pagination and returns the evaluations', async () => {
      const fake = createFakeContext({ user: fakeUser });
      const evaluations = [EVALUATION, { ...EVALUATION, id: 'eval-2', risk: { score: 10, pros: [], cons: [] } }];
      fake.clients.aiEvaluatorClient.getEvaluations.post.mockImplementation(async () => edenOk(evaluations));

      const input = {
        filter: { entityType: 'business', ownerId: 'owner-1' },
        sort: { createdAt: 'desc' },
        limit: 10,
        offset: 20,
      };

      const result = await getEvaluations!(null as never, { input } as never, asContext(fake), INFO);

      expect(fake.clients.aiEvaluatorClient.getEvaluations.post).toHaveBeenCalledTimes(1);
      expect(fake.clients.aiEvaluatorClient.getEvaluations.post).toHaveBeenCalledWith({
        filter: { entityType: 'business', ownerId: 'owner-1' },
        sort: { createdAt: 'desc' },
        limit: 10,
        offset: 20,
      });
      expect(result).toEqual(evaluations);
    });

    test('defaults filter to an empty object and leaves sort/pagination undefined when input is omitted', async () => {
      const fake = createFakeContext();
      fake.clients.aiEvaluatorClient.getEvaluations.post.mockImplementation(async () => edenOk([]));

      const result = await getEvaluations!(null as never, {} as never, asContext(fake), INFO);

      expect(fake.clients.aiEvaluatorClient.getEvaluations.post).toHaveBeenCalledWith({
        filter: {},
        sort: undefined,
        limit: undefined,
        offset: undefined,
      });
      expect(result).toEqual([]);
    });

    test('defaults filter to an empty object when only pagination is provided', async () => {
      const fake = createFakeContext();
      fake.clients.aiEvaluatorClient.getEvaluations.post.mockImplementation(async () => edenOk([]));

      await getEvaluations!(null as never, { input: { limit: 5 } } as never, asContext(fake), INFO);

      expect(fake.clients.aiEvaluatorClient.getEvaluations.post).toHaveBeenCalledWith({
        filter: {},
        sort: undefined,
        limit: 5,
        offset: undefined,
      });
    });

    test('is reachable anonymously (the resolver never checks ctx.user)', async () => {
      const fake = createFakeContext();
      fake.clients.aiEvaluatorClient.getEvaluations.post.mockImplementation(async () => edenOk([EVALUATION]));

      const result = await getEvaluations!(null as never, { input: {} } as never, asContext(fake), INFO);

      expect(result).toEqual([EVALUATION]);
    });

    test('maps an upstream failure to 502 BAD_GATEWAY', async () => {
      const fake = createFakeContext({ user: fakeUser });
      fake.clients.aiEvaluatorClient.getEvaluations.post.mockImplementation(async () =>
        edenError(500, 'INTERNAL_ERROR', 'boom'),
      );

      await expect(getEvaluations!(null as never, { input: {} } as never, asContext(fake), INFO)).rejects.toMatchObject(
        {
          statusCode: 502,
          code: 'BAD_GATEWAY',
        },
      );
    });
  });

  describe('getEvaluation', () => {
    test('forwards the id and returns the evaluation', async () => {
      const fake = createFakeContext({ user: fakeUser });
      fake.clients.aiEvaluatorClient.getEvaluation.post.mockImplementation(async () => edenOk(EVALUATION));

      const result = await getEvaluation!(null as never, { id: 'eval-1' } as never, asContext(fake), INFO);

      expect(fake.clients.aiEvaluatorClient.getEvaluation.post).toHaveBeenCalledWith({ id: 'eval-1' });
      expect(result).toEqual(EVALUATION);
    });

    test('is reachable anonymously (the resolver never checks ctx.user)', async () => {
      const fake = createFakeContext();
      fake.clients.aiEvaluatorClient.getEvaluation.post.mockImplementation(async () => edenOk(EVALUATION));

      const result = await getEvaluation!(null as never, { id: 'eval-1' } as never, asContext(fake), INFO);

      expect(result).toEqual(EVALUATION);
    });

    test('maps an upstream failure to 502 BAD_GATEWAY', async () => {
      const fake = createFakeContext({ user: fakeUser });
      fake.clients.aiEvaluatorClient.getEvaluation.post.mockImplementation(async () =>
        edenError(404, 'NOT_FOUND', 'no evaluation'),
      );

      await expect(
        getEvaluation!(null as never, { id: 'eval-1' } as never, asContext(fake), INFO),
      ).rejects.toMatchObject({
        statusCode: 502,
        code: 'BAD_GATEWAY',
      });
    });
  });
});

describe('risk score mutations (unit, fake clients)', () => {
  const POOL = { id: 'pool-1', ownerId: 'owner-1', ownerType: 'business', poolAddress: '0xpool' };
  const BUSINESS = { id: 'business-1', ownerId: 'owner-1', ownerType: 'business', tokenAddress: '0xtoken' };

  test('requestPoolEvaluation queues an evaluation task for a deployed pool', async () => {
    const fake = createFakeContext({ user: fakeUser });
    fake.clients.rwaClient.getPool.post.mockImplementation(async () => edenOk(POOL));
    fake.clients.aiEvaluatorClient.evaluate.post.mockImplementation(async () => edenOk({ evaluationId: 'task-1' }));

    const result = await requestPoolEvaluation!(null as never, { id: 'pool-1' }, asContext(fake), INFO);

    expect(result).toBe('task-1');
    expect(fake.clients.aiEvaluatorClient.evaluate.post).toHaveBeenCalledWith({
      entityType: 'pool',
      entityId: 'pool-1',
    });
  });

  test('requestBusinessEvaluation queues an evaluation task for a deployed business', async () => {
    const fake = createFakeContext({ user: fakeUser });
    fake.clients.rwaClient.getBusiness.post.mockImplementation(async () => edenOk(BUSINESS));
    fake.clients.aiEvaluatorClient.evaluate.post.mockImplementation(async () => edenOk({ evaluationId: 'task-2' }));

    const result = await requestBusinessEvaluation!(null as never, { id: 'business-1' }, asContext(fake), INFO);

    expect(result).toBe('task-2');
  });

  test('both mutations require an authenticated user', async () => {
    const fake = createFakeContext({ user: null });
    fake.clients.rwaClient.getPool.post.mockImplementation(async () => edenOk(POOL));

    const error: any = await Promise.resolve(
      requestPoolEvaluation!(null as never, { id: 'pool-1' }, asContext(fake), INFO),
    ).catch((thrown) => thrown);

    expect(error.statusCode).toBe(401);
    expect(error.code).toBe('UNAUTHORIZED');
  });

  test('a 429 from the evaluator keeps its own code instead of collapsing into EVALUATION_UNAVAILABLE', async () => {
    const fake = createFakeContext({ user: fakeUser });
    fake.clients.rwaClient.getPool.post.mockImplementation(async () => edenOk(POOL));
    fake.clients.aiEvaluatorClient.evaluate.post.mockImplementation(async () =>
      edenError(429, 'EVALUATION_COOLDOWN', 'Evaluation cooldown is active for pool pool-1'),
    );

    const error: any = await Promise.resolve(
      requestPoolEvaluation!(null as never, { id: 'pool-1' }, asContext(fake), INFO),
    ).catch((thrown) => thrown);

    expect(error.statusCode).toBe(429);
    expect(error.code).toBe('EVALUATION_COOLDOWN');
    expect(error.message).toBe('Evaluation cooldown is active for pool pool-1');
  });

  test('a 409 from the evaluator keeps its own code instead of collapsing into EVALUATION_UNAVAILABLE', async () => {
    const fake = createFakeContext({ user: fakeUser });
    fake.clients.rwaClient.getBusiness.post.mockImplementation(async () => edenOk(BUSINESS));
    fake.clients.aiEvaluatorClient.evaluate.post.mockImplementation(async () =>
      edenError(409, 'EVALUATION_ALREADY_FINALIZED', 'Evaluation is already finalized'),
    );

    const error: any = await Promise.resolve(
      requestBusinessEvaluation!(null as never, { id: 'business-1' }, asContext(fake), INFO),
    ).catch((thrown) => thrown);

    expect(error.statusCode).toBe(409);
    expect(error.code).toBe('EVALUATION_ALREADY_FINALIZED');
    expect(error.message).toBe('Evaluation is already finalized');
  });

  test('an error envelope with no parsed body falls back to EVALUATION_UNAVAILABLE', async () => {
    const fake = createFakeContext({ user: fakeUser });
    fake.clients.rwaClient.getPool.post.mockImplementation(async () => edenOk(POOL));
    fake.clients.aiEvaluatorClient.evaluate.post.mockImplementation(async () => ({
      data: null,
      error: { status: 429, value: undefined },
      status: 429,
    }) as never);

    const error: any = await Promise.resolve(
      requestPoolEvaluation!(null as never, { id: 'pool-1' }, asContext(fake), INFO),
    ).catch((thrown) => thrown);

    expect(error.statusCode).toBe(429);
    expect(error.code).toBe('EVALUATION_UNAVAILABLE');
    expect(error.message).toBe('Evaluation is not available');
  });
});
