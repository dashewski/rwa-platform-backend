import { Elysia } from 'elysia';
import { InboxConsumerDaemon } from '../daemons/inboxConsumer.daemon';
import { OutboxPublisherDaemon } from '../daemons/outboxPublisher.daemon';
import type { ServicesPlugin } from './services.plugin';
import type { ClientsPlugin } from './clients.plugin';
import { withTraceSync, withTraceAsync } from '@shared/monitoring/src/tracing';
import { logger } from '@shared/monitoring/src/monitoring.plugin';

export const createDaemonsPlugin = async (servicesPlugin: ServicesPlugin, clientsPlugin: ClientsPlugin) => {
  const inboxConsumerDaemon = withTraceSync(
    'loyalty.init.daemons.inbox_consumer',
    () =>
      new InboxConsumerDaemon(
        clientsPlugin.decorator.rabbitMQClient,
        servicesPlugin.decorator.inboxConsumerService,
        servicesPlugin.decorator.loyaltyService,
      ),
  );

  const outboxPublisherDaemon = withTraceSync(
    'loyalty.init.daemons.outbox_publisher',
    () =>
      new OutboxPublisherDaemon(
        servicesPlugin.decorator.outboxPublisherService,
        clientsPlugin.decorator.rabbitMQClient,
      ),
  );

  await withTraceAsync('loyalty.init.daemons.initialize', async () => {
    await inboxConsumerDaemon.initialize();
    await outboxPublisherDaemon.initialize();
  });

  const plugin = withTraceSync('loyalty.init.daemons.plugin', () =>
    new Elysia({ name: 'Daemons' })
      .use(servicesPlugin)
      .use(clientsPlugin)
      .decorate('inboxConsumerDaemon', inboxConsumerDaemon)
      .decorate('outboxPublisherDaemon', outboxPublisherDaemon)
      .onStop(async () => {
        await withTraceAsync('loyalty.stop.daemons', async () => {
          if (inboxConsumerDaemon) {
            await inboxConsumerDaemon.stop();
            logger.info('Inbox consumer daemon stopped');
          }

          if (outboxPublisherDaemon) {
            outboxPublisherDaemon.stop();
            logger.info('Outbox publisher daemon stopped');
          }
        });
      }),
  );

  return plugin;
};

export type DaemonsPlugin = Awaited<ReturnType<typeof createDaemonsPlugin>>;
