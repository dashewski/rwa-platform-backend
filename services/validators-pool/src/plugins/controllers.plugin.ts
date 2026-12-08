import { Elysia } from 'elysia';
import { getValidationTaskController } from '../controllers/getValidationTask.controller';
import type { ServicesPlugin } from './services.plugin';
import { withTraceSync } from '@shared/monitoring/src/tracing';

export const createControllersPlugin = (servicesPlugin: ServicesPlugin) => {
  const getValidationTaskCtrl = withTraceSync('validators-pool.init.controllers.get_validation_task', () =>
    getValidationTaskController(servicesPlugin),
  );

  const plugin = withTraceSync('validators-pool.init.controllers.plugin', () =>
    new Elysia({ name: 'Controllers' }).use(getValidationTaskCtrl),
  );

  return plugin;
};

export type ControllersPlugin = ReturnType<typeof createControllersPlugin>;
