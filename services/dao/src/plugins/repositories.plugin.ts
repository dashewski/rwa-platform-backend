import { Elysia } from 'elysia';
import mongoose from 'mongoose';
import { logger } from '@shared/monitoring/src/monitoring.plugin';
import { InboxConsumerMessageRepository } from '@shared/inbox-consumer';
import { DaoUserRepository } from '../repositories/daoUser.repository';
import { PlatformTokenTransferRepository } from '../repositories/platformTokenTransfer.repository';
import { StakingHistoryRepository } from '../repositories/stakingHistory.repository';
import { ProposalRepository } from '../repositories/proposal.repository';
import { ProposalVoteRepository } from '../repositories/proposalVote.repository';
import { TimelockTaskRepository } from '../repositories/timelockTask.repository';
import { TreasuryWithdrawalHistoryRepository } from '../repositories/treasuryWithdrawalHistory.repository';
import { TreasuryRewardsRoundRepository } from '../repositories/treasuryRewardsRound.repository';
import { TreasuryRewardsRoundClaimRepository } from '../repositories/treasuryRewardsRoundClaim.repository';
import { withTraceSync, withTraceAsync } from '@shared/monitoring/src/tracing';

export const createRepositoriesPlugin = async (mongoUri: string) => {
  const daoUserRepository = withTraceSync(
    'dao.init.repositories.dao_user',
    () => new DaoUserRepository(),
  );

  const platformTokenTransferRepository = withTraceSync(
    'dao.init.repositories.platform_token_transfer',
    () => new PlatformTokenTransferRepository(),
  );

  const stakingHistoryRepository = withTraceSync(
    'dao.init.repositories.staking_history',
    () => new StakingHistoryRepository(),
  );

  const proposalRepository = withTraceSync(
    'dao.init.repositories.proposal',
    () => new ProposalRepository(),
  );

  const proposalVoteRepository = withTraceSync(
    'dao.init.repositories.proposal_vote',
    () => new ProposalVoteRepository(),
  );

  const timelockTaskRepository = withTraceSync(
    'dao.init.repositories.timelock_task',
    () => new TimelockTaskRepository(),
  );

  const treasuryWithdrawalHistoryRepository = withTraceSync(
    'dao.init.repositories.treasury_withdrawal_history',
    () => new TreasuryWithdrawalHistoryRepository(),
  );

  const treasuryRewardsRoundRepository = withTraceSync(
    'dao.init.repositories.treasury_rewards_round',
    () => new TreasuryRewardsRoundRepository(),
  );

  const treasuryRewardsRoundClaimRepository = withTraceSync(
    'dao.init.repositories.treasury_rewards_round_claim',
    () => new TreasuryRewardsRoundClaimRepository(),
  );

  const inboxConsumerMessageRepository = withTraceSync(
    'dao.init.repositories.inbox_consumer_message',
    () => new InboxConsumerMessageRepository(),
  );

  await withTraceAsync('dao.init.repositories_plugin.mongoose', async (ctx) => {
    logger.info('Connecting to MongoDB', { uri: mongoUri });
    mongoose.connection.once('connected', () => {
      logger.info('MongoDB connected successfully');
      ctx.end();
    });
    await mongoose.connect(mongoUri);
  });

  const plugin = withTraceSync('dao.init.repositories.plugin', () =>
    new Elysia({ name: 'Repositories' })
      .decorate('daoUserRepository', daoUserRepository)
      .decorate('platformTokenTransferRepository', platformTokenTransferRepository)
      .decorate('stakingHistoryRepository', stakingHistoryRepository)
      .decorate('proposalRepository', proposalRepository)
      .decorate('proposalVoteRepository', proposalVoteRepository)
      .decorate('timelockTaskRepository', timelockTaskRepository)
      .decorate('treasuryWithdrawalHistoryRepository', treasuryWithdrawalHistoryRepository)
      .decorate('treasuryRewardsRoundRepository', treasuryRewardsRoundRepository)
      .decorate('treasuryRewardsRoundClaimRepository', treasuryRewardsRoundClaimRepository)
      .decorate('inboxConsumerMessageRepository', inboxConsumerMessageRepository)
      .onStop(async () => {
        await withTraceAsync('dao.stop.repositories_plugin', async () => {
          logger.info('Disconnecting from MongoDB');
          await mongoose.disconnect();
          logger.info('MongoDB disconnected successfully');
        });
      }),
  );

  return plugin;
};

export type RepositoriesPlugin = Awaited<ReturnType<typeof createRepositoriesPlugin>>;
