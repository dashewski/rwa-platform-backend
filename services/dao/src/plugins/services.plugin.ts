import { Elysia } from 'elysia';
import { InboxConsumerService } from '@shared/inbox-consumer';
import { DaoService } from '../services/dao.service';
import type { RepositoriesPlugin } from './repositories.plugin';
import { withTraceSync } from '@shared/monitoring/src/tracing';

export const createServicesPlugin = (repositoriesPlugin: RepositoriesPlugin) => {
  const daoService = withTraceSync(
    'dao.init.services.dao',
    () =>
      new DaoService(
        repositoriesPlugin.decorator.daoUserRepository,
        repositoriesPlugin.decorator.platformTokenTransferRepository,
        repositoriesPlugin.decorator.stakingHistoryRepository,
        repositoriesPlugin.decorator.proposalRepository,
        repositoriesPlugin.decorator.proposalVoteRepository,
        repositoriesPlugin.decorator.timelockTaskRepository,
        repositoriesPlugin.decorator.treasuryWithdrawalHistoryRepository,
        repositoriesPlugin.decorator.treasuryRewardsRoundRepository,
        repositoriesPlugin.decorator.treasuryRewardsRoundClaimRepository,
      ),
  );

  const inboxConsumerService = withTraceSync(
    'dao.init.services.inbox_consumer',
    () => new InboxConsumerService(repositoriesPlugin.decorator.inboxConsumerMessageRepository),
  );

  const plugin = withTraceSync('dao.init.services.plugin', () =>
    new Elysia({ name: 'Services' })
      .use(repositoriesPlugin)
      .decorate('daoService', daoService)
      .decorate('inboxConsumerService', inboxConsumerService),
  );

  return plugin;
};

export type ServicesPlugin = ReturnType<typeof createServicesPlugin>;
