/**
 * In-memory fake of the validators-pool eden client (src/clients/eden.clients.ts).
 *
 * The real client is an elysia treaty client produced by
 * createValidatorsPoolClient(); the services only rely on
 * `client.createValidationTask.post(body)` returning `{ data, error, status }`.
 * This fake mirrors that shape and resolves a successful task by default;
 * tests override a single call with
 * `client.createValidationTask.post.mockImplementationOnce(...)` to exercise
 * the `taskResponse.error` branch.
 */
import { mock } from 'bun:test';

export type CreateValidationTaskBody = {
  method: string;
  target: string;
  params: Record<string, unknown>;
  ownerId: string;
  ownerType: string;
  requiredSignatures: number;
  expired: number;
};

export type CreateValidationTaskResponse = {
  data: { id: string } | null;
  error: unknown;
  status: number;
};

export const DEFAULT_VALIDATION_TASK_ID = 'validation-task-1';

export function createFakeValidatorsPoolClient() {
  return {
    createValidationTask: {
      post: mock(
        async (_body: CreateValidationTaskBody): Promise<CreateValidationTaskResponse> => ({
          data: { id: DEFAULT_VALIDATION_TASK_ID },
          error: null,
          status: 200,
        }),
      ),
    },
  };
}

export type FakeValidatorsPoolClient = ReturnType<typeof createFakeValidatorsPoolClient>;
