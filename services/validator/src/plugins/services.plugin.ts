import { Elysia } from 'elysia';
import { InboxConsumerService } from '@shared/inbox-consumer';
import { OutboxPublisherService } from '@shared/outbox-publisher';
import { ValidationService } from '../services/validation.service';
import type { ClientsPlugin } from './clients.plugin';
import type { RepositoriesPlugin } from './repositories.plugin';
import { withTraceSync } from '@shared/monitoring/src/tracing';

export const createServicesPlugin = (
  repositoriesPlugin: RepositoriesPlugin,
  clientsPlugin: ClientsPlugin,
  privateKey: string,
  networks: Array<{ chainId: string; factoryAddress: string }>,
  referralTreasuries: Array<{ chainId: string; referralTreasuryAddress: string }>,
) => {
  const outboxPublisherService = withTraceSync(
    'validator.init.services.outbox_publisher',
    () =>
      new OutboxPublisherService(
        clientsPlugin.decorator.rabbitMQClient,
        repositoriesPlugin.decorator.outboxPublisherMessageRepository,
      ),
  );

  const inboxConsumerService = withTraceSync(
    'validator.init.services.inbox_consumer',
    () => new InboxConsumerService(repositoriesPlugin.decorator.inboxConsumerMessageRepository),
  );

  const validationService = withTraceSync(
    'validator.init.services.validation',
    () =>
      new ValidationService(
        repositoriesPlugin.decorator.validationRecordRepository,
        outboxPublisherService,
        clientsPlugin.decorator.rwaClient,
        clientsPlugin.decorator.loyaltyClient,
        networks,
        referralTreasuries,
        privateKey,
      ),
  );

  const plugin = withTraceSync('validator.init.services.plugin', () =>
    new Elysia({ name: 'Services' })
      .use(repositoriesPlugin)
      .use(clientsPlugin)
      .decorate('outboxPublisherService', outboxPublisherService)
      .decorate('inboxConsumerService', inboxConsumerService)
      .decorate('validationService', validationService),
  );

  return plugin;
};

export type ServicesPlugin = ReturnType<typeof createServicesPlugin>;
