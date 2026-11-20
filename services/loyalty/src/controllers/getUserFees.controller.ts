import { Elysia } from 'elysia';
import type { ServicesPlugin } from '../plugins/services.plugin';
import { getUserFeesRequest, getUserFeesResponse } from '../models/validation/loyalty.validation';

// Private endpoint
export const getUserFeesController = (servicesPlugin: ServicesPlugin) => {
  return new Elysia({ name: 'GetUserFeesController' }).use(servicesPlugin).post(
    '/getUserFees',
    async ({ body, loyaltyService }) => {
      return await loyaltyService.getUserFees(body);
    },
    {
      body: getUserFeesRequest,
      response: getUserFeesResponse,
    },
  );
};
