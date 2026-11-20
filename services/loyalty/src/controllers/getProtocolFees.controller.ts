import { Elysia } from 'elysia';
import type { ServicesPlugin } from '../plugins/services.plugin';
import { getProtocolFeesRequest, getProtocolFeesResponse } from '../models/validation/loyalty.validation';

// Private endpoint
export const getProtocolFeesController = (servicesPlugin: ServicesPlugin) => {
  return new Elysia({ name: 'GetProtocolFeesController' }).use(servicesPlugin).post(
    '/getProtocolFees',
    async ({ body, loyaltyService }) => {
      return await loyaltyService.getProtocolFees(body);
    },
    {
      body: getProtocolFeesRequest,
      response: getProtocolFeesResponse,
    },
  );
};
