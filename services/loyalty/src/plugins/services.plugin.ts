import { Elysia } from 'elysia';
import { InboxConsumerService } from '@shared/inbox-consumer';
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
        clientsPlugin.decorator.signersManagerClient,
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
      .decorate('inboxConsumerService', inboxConsumerService),
  );

  return plugin;
};

export type ServicesPlugin = ReturnType<typeof createServicesPlugin>;
