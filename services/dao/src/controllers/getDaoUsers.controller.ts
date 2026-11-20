import { Elysia } from 'elysia';
import type { ServicesPlugin } from '../plugins/services.plugin';
import { getDaoUsersRequest, getDaoUsersResponse } from '../models/validation/dao.validation';

// Private endpoint
export const getDaoUsersController = (servicesPlugin: ServicesPlugin) => {
  return new Elysia({ name: 'getDaoUsersController' }).use(servicesPlugin).post(
    '/getDaoUsers',
    async ({ body, daoService }) => {
      return await daoService.getDaoUsers(body);
    },
    {
      body: getDaoUsersRequest,
      response: getDaoUsersResponse,
    },
  );
};
