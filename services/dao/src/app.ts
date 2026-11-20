import { Elysia } from 'elysia';
import { monitoringPlugin } from '@shared/monitoring/src/monitoring.plugin';
import { healthPlugin } from '@shared/monitoring/src/health.plugin';
import { ErrorHandlerPlugin } from '@shared/errors/error-handler.plugin';
import { createRepositoriesPlugin } from './plugins/repositories.plugin';
import { createClientsPlugin } from './plugins/clients.plugin';
import { createServicesPlugin } from './plugins/services.plugin';
import { createDaemonsPlugin } from './plugins/daemons.plugin';
import { createControllersPlugin } from './plugins/controllers.plugin';
import { withTraceSync, withTraceAsync } from '@shared/monitoring/src/tracing';

export async function createApp(mongoUri: string, rabbitMqUri: string, chainIds: string[]) {
  const repositoriesPlugin = await withTraceAsync(
    'dao.init.repositories_plugin',
    async () => await createRepositoriesPlugin(mongoUri),
  );

  const clientsPlugin = await withTraceAsync(
    'dao.init.clients_plugin',
    async () => await createClientsPlugin(rabbitMqUri, chainIds),
  );

  const servicesPlugin = withTraceSync('dao.init.services_plugin', () => createServicesPlugin(repositoriesPlugin));

  const controllersPlugin = withTraceSync('dao.init.controllers_plugin', () =>
    createControllersPlugin(servicesPlugin),
  );

  const daemonsPlugin = await withTraceAsync(
    'dao.init.daemons_plugin',
    async () => await createDaemonsPlugin(servicesPlugin, clientsPlugin),
  );

  const app = withTraceSync('dao.init.elysia', () => {
    return new Elysia()
      .use(monitoringPlugin)
      .use(healthPlugin)
      .onError(ErrorHandlerPlugin)
      .use(repositoriesPlugin)
      .use(clientsPlugin)
      .use(servicesPlugin)
      .use(controllersPlugin)
      .use(daemonsPlugin);
  });

  return app;
}
