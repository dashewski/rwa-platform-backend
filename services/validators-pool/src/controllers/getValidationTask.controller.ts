import { Elysia } from 'elysia';
import { getValidationTaskRequest, getValidationTaskResponse } from '../models/validation/validation.validation';
import type { ServicesPlugin } from '../plugins/services.plugin';

// Private endpoint
export const getValidationTaskController = (servicesPlugin: ServicesPlugin) => {
  return new Elysia({ name: 'GetValidationTaskController' }).use(servicesPlugin).post(
    '/getValidationTask',
    async ({ body, validationTasksService }) => {
      return await validationTasksService.getTask(body.taskId);
    },
    {
      body: getValidationTaskRequest,
      response: getValidationTaskResponse,
    },
  );
};
