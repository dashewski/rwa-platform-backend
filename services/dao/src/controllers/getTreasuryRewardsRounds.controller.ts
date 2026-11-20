import { Elysia } from 'elysia';
import type { ServicesPlugin } from '../plugins/services.plugin';
import { getTreasuryRewardsRoundsRequest, getTreasuryRewardsRoundsResponse } from '../models/validation/dao.validation';

// Private endpoint
export const getTreasuryRewardsRoundsController = (servicesPlugin: ServicesPlugin) => {
  return new Elysia({ name: 'getTreasuryRewardsRoundsController' }).use(servicesPlugin).post(
    '/getTreasuryRewardsRounds',
    async ({ body, daoService }) => {
      return await daoService.getTreasuryRewardsRounds(body);
    },
    {
      body: getTreasuryRewardsRoundsRequest,
      response: getTreasuryRewardsRoundsResponse,
    },
  );
};
