import { Elysia } from 'elysia';
import { InboxConsumerService } from '@shared/inbox-consumer';
import { OutboxPublisherService } from '@shared/outbox-publisher';
import { LoyaltyService } from '../services/loyalty.service';
import type { RepositoriesPlugin } from './repositories.plugin';
import type { ClientsPlugin } from './clients.plugin';
import { withTraceSync } from '@shared/monitoring/src/tracing';

export const createServicesPlugin = (
  repositoriesPlugin: RepositoriesPlugin,
  clientsPlugin: ClientsPlugin,
  referralRewardBasisPoints: number,
  feeTokenDecimals: Record<string, Record<string, number>>,
  supportedNetworks: any[],
) => {
  const outboxPublisherService = withTraceSync(
    'loyalty.init.services.outbox_publisher',
    () =>
      new OutboxPublisherService(
        clientsPlugin.decorator.rabbitMQClient,
        repositoriesPlugin.decorator.outboxPublisherMessageRepository,
      ),
  );

  const loyaltyService = withTraceSync(
    'loyalty.init.services.loyalty',
    () =>
      new LoyaltyService(
        repositoriesPlugin.decorator.protocolFeesRepository,
        repositoriesPlugin.decorator.referralRepository,
        repositoriesPlugin.decorator.referrerBalanceRepository,
        repositoriesPlugin.decorator.referrerRewardRepository,
        repositoriesPlugin.decorator.referrerWithdrawalRepository,
        repositoriesPlugin.decorator.userFeesRepository,
        referralRewardBasisPoints,
        feeTokenDecimals,
        outboxPublisherService,
        supportedNetworks,
      ),
  );

  const inboxConsumerService = withTraceSync(
    'loyalty.init.services.inbox_consumer',
    () => new InboxConsumerService(repositoriesPlugin.decorator.inboxConsumerMessageRepository),
  );

  const plugin = withTraceSync('loyalty.init.services.plugin', () =>
    new Elysia({ name: 'Services' })
      .use(repositoriesPlugin)
      .use(clientsPlugin)
      .decorate('loyaltyService', loyaltyService)
      .decorate('inboxConsumerService', inboxConsumerService)
      .decorate('outboxPublisherService', outboxPublisherService),
  );

  return plugin;
};

export type ServicesPlugin = ReturnType<typeof createServicesPlugin>;
