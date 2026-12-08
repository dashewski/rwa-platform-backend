import { AppError } from '@shared/errors/app-errors';
import type { QueryResolvers } from '../../../../generated/types';

export const getValidationTask: QueryResolvers['getValidationTask'] = async (
  _parent,
  { input },
  { services, clients, user },
) => {
  if (!user) {
    throw new AppError({
      message: 'Authentication required',
      statusCode: 401,
      code: 'UNAUTHORIZED',
    });
  }

  const response = await clients.validatorsPoolClient.getValidationTask.post({
    taskId: input.taskId,
  });

  if (response.error) {
    throw new AppError({
      message: 'Failed to get validation task',
      statusCode: 502,
      code: 'BAD_GATEWAY',
    });
  }

  const validationTask = response.data;

  await services.ownership.checkOwnership({
    userId: user.id,
    ownerId: validationTask.ownerId,
    ownerType: validationTask.ownerType,
    permission: 'deploy',
  });

  return validationTask;
};
