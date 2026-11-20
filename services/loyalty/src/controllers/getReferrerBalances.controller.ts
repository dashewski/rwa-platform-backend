import { Elysia } from 'elysia';
import type { ServicesPlugin } from '../plugins/services.plugin';
import { getReferrerBalancesRequest, getReferrerBalancesResponse } from '../models/validation/loyalty.validation';

// Private endpoint
export const getReferrerBalancesController = (servicesPlugin: ServicesPlugin) => {
  return new Elysia({ name: 'GetReferrerBalancesController' }).use(servicesPlugin).post(
    '/getReferrerBalances',
    async ({ body, loyaltyService }) => {
      return await loyaltyService.getReferrerBalances(body);
    },
    {
      body: getReferrerBalancesRequest,
      response: getReferrerBalancesResponse,
    },
  );
};
