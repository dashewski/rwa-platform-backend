import { Elysia } from 'elysia';
import type { ServicesPlugin } from '../plugins/services.plugin';
import { getPlatformTokenTransfersRequest, getPlatformTokenTransfersResponse } from '../models/validation/dao.validation';

// Private endpoint
export const getPlatformTokenTransfersController = (servicesPlugin: ServicesPlugin) => {
  return new Elysia({ name: 'getPlatformTokenTransfersController' }).use(servicesPlugin).post(
    '/getPlatformTokenTransfers',
    async ({ body, daoService }) => {
      return await daoService.getPlatformTokenTransfers(body);
    },
    {
      body: getPlatformTokenTransfersRequest,
      response: getPlatformTokenTransfersResponse,
    },
  );
};
