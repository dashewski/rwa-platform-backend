import { Elysia } from 'elysia';
import { logger } from '@shared/monitoring/src/monitoring.plugin';
import { InboxConsumerDaemon } from '../daemons/inboxConsumer.daemon';
import { OutboxPublisherDaemon } from '../daemons/outboxPublisher.daemon';
import type { ServicesPlugin } from './services.plugin';
import type { ClientsPlugin } from './clients.plugin';
import { withTraceAsync, withTraceSync } from '@shared/monitoring/src/tracing';

export const createDaemonsPlugin = async (servicesPlugin: ServicesPlugin, clientsPlugin: ClientsPlugin) => {
  const inboxConsumerDaemon = withTraceSync(
    'validator.init.daemons.inbox_consumer',
    () =>
      new InboxConsumerDaemon(
        clientsPlugin.decorator.rabbitMQClient,
        servicesPlugin.decorator.inboxConsumerService,
        servicesPlugin.decorator.validationService,
      ),
  );

  const outboxPublisherDaemon = withTraceSync(
    'validator.init.daemons.outbox_publisher',
    () =>
      new OutboxPublisherDaemon(
        servicesPlugin.decorator.outboxPublisherService,
        clientsPlugin.decorator.rabbitMQClient,
      ),
  );

  await withTraceAsync('validator.init.daemons.initialize', async () => {
    await inboxConsumerDaemon.initialize();
    await outboxPublisherDaemon.initialize();
    logger.info('Daemons started');
  });

  const plugin = withTraceSync('validator.init.daemons.plugin', () =>
    new Elysia({ name: 'Daemons' })
      .use(servicesPlugin)
      .use(clientsPlugin)
      .decorate('inboxConsumerDaemon', inboxConsumerDaemon)
      .decorate('outboxPublisherDaemon', outboxPublisherDaemon)
      .onStop(async () => {
        await withTraceAsync('validator.stop.daemons', async () => {
          inboxConsumerDaemon.stop();
          outboxPublisherDaemon.stop();
          logger.info('Daemons stopped');
        });
      }),
  );

  return plugin;
};

export type DaemonsPlugin = Awaited<ReturnType<typeof createDaemonsPlugin>>;
