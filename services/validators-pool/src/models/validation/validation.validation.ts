import { t } from 'elysia';

const validationTaskSchema = t.Object({
  id: t.String(),
  method: t.String(),
  target: t.String(),
  ownerId: t.String(),
  ownerType: t.String(),
  requiredSignatures: t.Number(),
  expired: t.Number(),
  completed: t.Boolean(),
  signatures: t.Optional(
    t.Array(
      t.Object({
        validator: t.String(),
        hash: t.String(),
        signature: t.String(),
      }),
    ),
  ),
});

export const getValidationTaskRequest = t.Object({
  taskId: t.String(),
});

export const getValidationTaskResponse = validationTaskSchema;
