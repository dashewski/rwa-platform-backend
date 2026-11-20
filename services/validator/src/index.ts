import { createApp } from './app';
import { withTraceAsync } from '@shared/monitoring/src/tracing';

const factories: Record<string, string> = JSON.parse(String(process.env.FACTORIES));
const referralTreasuries: Record<string, string> = JSON.parse(String(process.env.REFERRAL_TREASURIES ?? '{}'));

const app = await withTraceAsync('validator.init.main', async () => {
  return await createApp(
    String(process.env.MONGODB_URI) + '/' + String(process.env.MONGODB_DBNAME),
    String(process.env.RABBITMQ_URL),
    String(process.env.SERVICE_NAME),
    String(process.env.VALIDATOR_PRIVATE_KEY),
    String(process.env.RWA_URL),
    String(process.env.LOYALTY_URL),
    Object.entries(factories).map(([chainId, factoryAddress]) => ({ chainId, factoryAddress })),
    Object.entries(referralTreasuries).map(([chainId, referralTreasuryAddress]) => ({
      chainId,
      referralTreasuryAddress,
    })),
  );
});

app.listen(Number(process.env.PORT));

const shutdown = async () => {
  try {
    await app.stop();
    process.exit(0);
  } catch (error) {
    process.exit(1);
  }
};

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

export type App = typeof app;
