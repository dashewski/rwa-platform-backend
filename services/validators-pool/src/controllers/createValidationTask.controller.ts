import { Elysia } from 'elysia';
import {
  createValidationTaskRequest,
  createValidationTaskResponse,
} from '../models/validation/validation.validation';
import type { ServicesPlugin } from '../plugins/services.plugin';

// Private endpoint
export const createValidationTaskController = (servicesPlugin: ServicesPlugin) => {
  return new Elysia({ name: 'CreateValidationTaskController' }).use(servicesPlugin).post(
    '/createValidationTask',
    async ({ body, validationTasksService }) => {
      return await validationTasksService.createTask(body);
    },
    {
      body: createValidationTaskRequest,
      response: createValidationTaskResponse,
    },
  );
};
