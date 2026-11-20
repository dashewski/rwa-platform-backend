import { Elysia } from 'elysia';
import { monitoringPlugin } from '@shared/monitoring/src/monitoring.plugin';
import { healthPlugin } from '@shared/monitoring/src/health.plugin';
import { ErrorHandlerPlugin } from '@shared/errors/error-handler.plugin';
import { createRepositoriesPlugin } from './plugins/repositories.plugin';
import { createClientsPlugin } from './plugins/clients.plugin';
import { createServicesPlugin } from './plugins/services.plugin';
import { createDaemonsPlugin } from './plugins/daemons.plugin';
import { withTraceSync, withTraceAsync } from '@shared/monitoring/src/tracing';

export async function createApp(
  mongoUri: string,
  rabbitMqUri: string,
  validatorName: string,
  privateKey: string,
  rwaUrl: string,
  loyaltyUrl: string,
  networks: Array<{ chainId: string; factoryAddress: string }>,
  referralTreasuries: Array<{ chainId: string; referralTreasuryAddress: string }>,
) {
  const repositoriesPlugin = await withTraceAsync(
    'validator.init.repositories_plugin',
    async () => await createRepositoriesPlugin(mongoUri),
  );

  const clientsPlugin = await withTraceAsync(
    'validator.init.clients_plugin',
    async () => await createClientsPlugin(rabbitMqUri, validatorName, rwaUrl, loyaltyUrl),
  );

  const servicesPlugin = withTraceSync('validator.init.services_plugin', () =>
    createServicesPlugin(repositoriesPlugin, clientsPlugin, privateKey, networks, referralTreasuries),
  );

  const daemonsPlugin = await withTraceAsync(
    'validator.init.daemons_plugin',
    async () => await createDaemonsPlugin(servicesPlugin, clientsPlugin),
  );

  const app = withTraceSync('validator.init.elysia', () => {
    return new Elysia()
      .use(monitoringPlugin)
      .use(healthPlugin)
      .onError(ErrorHandlerPlugin)
      .use(repositoriesPlugin)
      .use(clientsPlugin)
      .use(servicesPlugin)
      .use(daemonsPlugin);
  });

  return app;
}
