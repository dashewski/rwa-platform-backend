import { Elysia } from 'elysia';
import type { ServicesPlugin } from '../plugins/services.plugin';
import { getReferrerRewardsRequest, getReferrerRewardsResponse } from '../models/validation/loyalty.validation';

// Private endpoint
export const getReferrerRewardsController = (servicesPlugin: ServicesPlugin) => {
  return new Elysia({ name: 'GetReferrerRewardsController' }).use(servicesPlugin).post(
    '/getReferrerRewards',
    async ({ body, loyaltyService }) => {
      return await loyaltyService.getReferrerRewards(body);
    },
    {
      body: getReferrerRewardsRequest,
      response: getReferrerRewardsResponse,
    },
  );
};
