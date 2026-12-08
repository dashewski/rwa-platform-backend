import { Elysia } from 'elysia';
import { RabbitMQClient } from '../clients/rabbitmq.client';
import { logger } from '@shared/monitoring/src/monitoring.plugin';
import { withTraceSync, withTraceAsync } from '@shared/monitoring/src/tracing';

export const createClientsPlugin = async (rabbitMqUri: string, chainIds: string[]) => {
  const rabbitMQClient = withTraceSync(
    'loyalty.init.clients.rabbitmq',
    () => new RabbitMQClient(rabbitMqUri, chainIds),
  );

  await withTraceAsync('loyalty.init.clients.rabbitmq_connect', async () => {
    logger.info('Initializing RabbitMQ client');
    await rabbitMQClient.initialize();
    logger.info('RabbitMQ client initialized successfully');
  });

  const plugin = withTraceSync('loyalty.init.clients.plugin', () =>
    new Elysia({ name: 'Clients' })
      .decorate('rabbitMQClient', rabbitMQClient)
      .onStop(async () => {
        await withTraceAsync('loyalty.stop.clients', async () => {
          logger.info('Shutting down RabbitMQ client');
          await rabbitMQClient.disconnect();
        });
      }),
  );

  return plugin;
};

export type ClientsPlugin = Awaited<ReturnType<typeof createClientsPlugin>>;
