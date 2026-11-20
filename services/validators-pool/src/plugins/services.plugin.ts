import { Elysia } from 'elysia';
import { InboxConsumerService } from '@shared/inbox-consumer';
import { OutboxPublisherService } from '@shared/outbox-publisher';
import { ValidationTasksService } from '../services/validationTasks.service';
import type { ClientsPlugin } from './clients.plugin';
import type { RepositoriesPlugin } from './repositories.plugin';
import { withTraceSync } from '@shared/monitoring/src/tracing';

export const createServicesPlugin = (repositoriesPlugin: RepositoriesPlugin, clientsPlugin: ClientsPlugin) => {
  const outboxPublisherService = withTraceSync(
    'validators-pool.init.services.outbox_publisher',
    () =>
      new OutboxPublisherService(
        clientsPlugin.decorator.rabbitMQClient,
        repositoriesPlugin.decorator.outboxPublisherMessageRepository,
      ),
  );

  const inboxConsumerService = withTraceSync(
    'validators-pool.init.services.inbox_consumer',
    () => new InboxConsumerService(repositoriesPlugin.decorator.inboxConsumerMessageRepository),
  );

  const validationTasksService = withTraceSync(
    'validators-pool.init.services.validation_tasks',
    () =>
      new ValidationTasksService(
        repositoriesPlugin.decorator.validationTaskRepository,
        repositoriesPlugin.decorator.validationSignatureRepository,
        outboxPublisherService,
      ),
  );

  const plugin = withTraceSync('validators-pool.init.services.plugin', () =>
    new Elysia({ name: 'Services' })
      .use(repositoriesPlugin)
      .use(clientsPlugin)
      .decorate('outboxPublisherService', outboxPublisherService)
      .decorate('inboxConsumerService', inboxConsumerService)
      .decorate('validationTasksService', validationTasksService),
  );

  return plugin;
};

export type ServicesPlugin = ReturnType<typeof createServicesPlugin>;
