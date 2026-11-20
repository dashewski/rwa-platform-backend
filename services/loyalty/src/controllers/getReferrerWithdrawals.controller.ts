import { Elysia } from 'elysia';
import type { ServicesPlugin } from '../plugins/services.plugin';
import {
  getReferrerWithdrawalsRequest,
  getReferrerWithdrawalsResponse,
} from '../models/validation/loyalty.validation';

// Private endpoint
export const getReferrerWithdrawalsController = (servicesPlugin: ServicesPlugin) => {
  return new Elysia({ name: 'GetReferrerWithdrawalsController' }).use(servicesPlugin).post(
    '/getReferrerWithdrawals',
    async ({ body, loyaltyService }) => {
      return await loyaltyService.getReferrerWithdrawals(body);
    },
    {
      body: getReferrerWithdrawalsRequest,
      response: getReferrerWithdrawalsResponse,
    },
  );
};
