import { Elysia } from 'elysia';
import { logger } from '@shared/monitoring/src/monitoring.plugin';
import { RabbitMQClient } from '../clients/rabbitmq.client';
import { createEdenClient, createLoyaltyClient } from '../clients/eden.client';
import { withTraceSync, withTraceAsync } from '@shared/monitoring/src/tracing';

export const createClientsPlugin = async (
  rabbitMqUri: string,
  validatorName: string,
  rwaUrl: string,
  loyaltyUrl: string,
) => {
  const rabbitMQClient = withTraceSync(
    'validator.init.clients.rabbitmq',
    () => new RabbitMQClient(rabbitMqUri, validatorName),
  );

  const rwaClient = withTraceSync('validator.init.clients.rwa', () => createEdenClient(rwaUrl));

  const loyaltyClient = withTraceSync('validator.init.clients.loyalty', () => createLoyaltyClient(loyaltyUrl));

  await withTraceAsync('validator.init.clients.rabbitmq_connect', async () => {
    logger.info('Initializing RabbitMQ client');
    await rabbitMQClient.initialize();
    logger.info('RabbitMQ client initialized successfully');
  });

  const plugin = withTraceSync('validator.init.clients.plugin', () =>
    new Elysia({ name: 'Clients' })
      .decorate('rabbitMQClient', rabbitMQClient)
      .decorate('rwaClient', rwaClient)
      .decorate('loyaltyClient', loyaltyClient)
      .onStop(async () => {
        await withTraceAsync('validator.stop.clients', async () => {
          logger.info('Shutting down RabbitMQ client');
          await rabbitMQClient.disconnect();
          logger.info('RabbitMQ client shut down successfully');
        });
      }),
  );

  return plugin;
};

export type ClientsPlugin = Awaited<ReturnType<typeof createClientsPlugin>>;
