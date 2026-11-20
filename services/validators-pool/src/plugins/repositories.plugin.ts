import { Elysia } from 'elysia';
import mongoose from 'mongoose';
import { logger } from '@shared/monitoring/src/monitoring.plugin';
import { InboxConsumerMessageRepository } from '@shared/inbox-consumer';
import { OutboxPublisherMessageRepository } from '@shared/outbox-publisher';
import { ValidationTaskRepository } from '../repositories/validationTask.repository';
import { ValidationSignatureRepository } from '../repositories/validationSignature.repository';
import { withTraceSync, withTraceAsync } from '@shared/monitoring/src/tracing';

export const createRepositoriesPlugin = async (mongoUri: string) => {
  const validationTaskRepository = withTraceSync(
    'validators-pool.init.repositories.validation_task',
    () => new ValidationTaskRepository(),
  );

  const validationSignatureRepository = withTraceSync(
    'validators-pool.init.repositories.validation_signature',
    () => new ValidationSignatureRepository(),
  );

  const inboxConsumerMessageRepository = withTraceSync(
    'validators-pool.init.repositories.inbox_consumer_message',
    () => new InboxConsumerMessageRepository(),
  );

  const outboxPublisherMessageRepository = withTraceSync(
    'validators-pool.init.repositories.outbox_publisher_message',
    () => new OutboxPublisherMessageRepository(),
  );

  await withTraceAsync('validators-pool.init.repositories_plugin.mongoose', async (ctx) => {
    logger.info('Connecting to MongoDB', { uri: mongoUri });
    mongoose.connection.once('connected', () => {
      logger.info('MongoDB connected successfully');
      ctx.end();
    });
    await mongoose.connect(mongoUri);
  });

  const plugin = withTraceSync('validators-pool.init.repositories.plugin', () =>
    new Elysia({ name: 'Repositories' })
      .decorate('validationTaskRepository', validationTaskRepository)
      .decorate('validationSignatureRepository', validationSignatureRepository)
      .decorate('inboxConsumerMessageRepository', inboxConsumerMessageRepository)
      .decorate('outboxPublisherMessageRepository', outboxPublisherMessageRepository)
      .onStop(async () => {
        await withTraceAsync('validators-pool.stop.repositories_plugin', async () => {
          logger.info('Disconnecting from MongoDB');
          await mongoose.disconnect();
          logger.info('MongoDB disconnected successfully');
        });
      }),
  );

  return plugin;
};

export type RepositoriesPlugin = Awaited<ReturnType<typeof createRepositoriesPlugin>>;
