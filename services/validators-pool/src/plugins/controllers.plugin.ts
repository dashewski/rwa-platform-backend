import { Elysia } from 'elysia';
import { createValidationTaskController } from '../controllers/createValidationTask.controller';
import { getValidationTaskController } from '../controllers/getValidationTask.controller';
import type { ServicesPlugin } from './services.plugin';
import { withTraceSync } from '@shared/monitoring/src/tracing';

export const createControllersPlugin = (servicesPlugin: ServicesPlugin) => {
  const createValidationTaskCtrl = withTraceSync('validators-pool.init.controllers.create_validation_task', () =>
    createValidationTaskController(servicesPlugin),
  );

  const getValidationTaskCtrl = withTraceSync('validators-pool.init.controllers.get_validation_task', () =>
    getValidationTaskController(servicesPlugin),
  );

  const plugin = withTraceSync('validators-pool.init.controllers.plugin', () =>
    new Elysia({ name: 'Controllers' }).use(createValidationTaskCtrl).use(getValidationTaskCtrl),
  );

  return plugin;
};

export type ControllersPlugin = ReturnType<typeof createControllersPlugin>;
