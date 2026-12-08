import { Elysia } from 'elysia';
import { yogaServer } from '../graphql/server';

// Public endpoint
export const GraphQLController = new Elysia({ name: 'GraphQLController' })
  .all('/graphql', (context) => yogaServer.handle(context.request))
  .all('/graphql/stream', (context) => yogaServer.handle(context.request));
