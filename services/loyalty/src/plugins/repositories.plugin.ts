import { Elysia } from 'elysia';
import mongoose from 'mongoose';
import { logger } from '@shared/monitoring/src/monitoring.plugin';
import { ProtocolFeesRepository } from '../repositories/protocolFees.repository';
import { ReferralRepository } from '../repositories/referral.repository';
import { ReferrerRewardRepository } from '../repositories/referrerReward.repository';
import { ReferrerWithdrawalRepository } from '../repositories/referrerWithdrawal.repository';
import { ReferrerBalanceRepository } from '../repositories/referrerBalance.repository';
import { UserFeesRepository } from '../repositories/userFees.repository';
import { InboxConsumerMessageRepository } from '@shared/inbox-consumer';
import { OutboxPublisherMessageRepository } from '@shared/outbox-publisher';
import { withTraceSync, withTraceAsync } from '@shared/monitoring/src/tracing';

export const createRepositoriesPlugin = async (mongoUri: string) => {
  const protocolFeesRepository = withTraceSync(
    'loyalty.init.repositories.protocol_fees',
    () => new ProtocolFeesRepository(),
  );

  const referralRepository = withTraceSync('loyalty.init.repositories.referral', () => new ReferralRepository());

  const referrerRewardRepository = withTraceSync(
    'loyalty.init.repositories.referrer_reward',
    () => new ReferrerRewardRepository(),
  );

  const referrerWithdrawalRepository = withTraceSync(
    'loyalty.init.repositories.referrer_withdrawal',
    () => new ReferrerWithdrawalRepository(),
  );

  const referrerBalanceRepository = withTraceSync(
    'loyalty.init.repositories.referrer_balance',
    () => new ReferrerBalanceRepository(),
  );

  const userFeesRepository = withTraceSync('loyalty.init.repositories.user_fees', () => new UserFeesRepository());

  const inboxConsumerMessageRepository = withTraceSync(
    'loyalty.init.repositories.inbox_consumer_message',
    () => new InboxConsumerMessageRepository(),
  );

  const outboxPublisherMessageRepository = withTraceSync(
    'loyalty.init.repositories.outbox_publisher_message',
    () => new OutboxPublisherMessageRepository(),
  );

  await withTraceAsync('loyalty.init.repositories_plugin.mongoose', async (ctx) => {
    logger.info('Connecting to MongoDB', { uri: mongoUri });
    mongoose.connection.once('connected', () => {
      logger.info('MongoDB connected successfully');
      ctx.end();
    });
    await mongoose.connect(mongoUri);
  });

  const plugin = withTraceSync('loyalty.init.repositories.plugin', () =>
    new Elysia({ name: 'Repositories' })
      .decorate('protocolFeesRepository', protocolFeesRepository)
      .decorate('referralRepository', referralRepository)
      .decorate('referrerRewardRepository', referrerRewardRepository)
      .decorate('referrerWithdrawalRepository', referrerWithdrawalRepository)
      .decorate('referrerBalanceRepository', referrerBalanceRepository)
      .decorate('userFeesRepository', userFeesRepository)
      .decorate('inboxConsumerMessageRepository', inboxConsumerMessageRepository)
      .decorate('outboxPublisherMessageRepository', outboxPublisherMessageRepository)
      .onStop(async () => {
        await withTraceAsync('loyalty.stop.repositories_plugin', async () => {
          logger.info('Disconnecting from MongoDB');
          await mongoose.disconnect();
          logger.info('MongoDB disconnected successfully');
        });
      }),
  );

  return plugin;
};

export type RepositoriesPlugin = Awaited<ReturnType<typeof createRepositoriesPlugin>>;
