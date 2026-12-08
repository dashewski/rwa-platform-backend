import { Elysia } from 'elysia';
import { monitoringPlugin, logger } from '@shared/monitoring/src/monitoring.plugin';
import { healthPlugin } from '@shared/monitoring/src/health.plugin';
import { GraphQLController } from './controllers/graphql.controller';

const port = Number(process.env.PORT);

new Elysia({
  serve: {
    idleTimeout: 30,
  },
})
  .use(monitoringPlugin)
  .use(healthPlugin)
  .state('startTime', 0 as number)
  .use(GraphQLController)
  .listen(port);

logger.info(`Server is running on http://localhost:${port}/`);
