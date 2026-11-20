import { Elysia } from 'elysia';
import type { ServicesPlugin } from '../plugins/services.plugin';
import { getTreasuryRewardsRoundClaimsRequest, getTreasuryRewardsRoundClaimsResponse } from '../models/validation/dao.validation';

// Private endpoint
export const getTreasuryRewardsRoundClaimsController = (servicesPlugin: ServicesPlugin) => {
  return new Elysia({ name: 'getTreasuryRewardsRoundClaimsController' }).use(servicesPlugin).post(
    '/getTreasuryRewardsRoundClaims',
    async ({ body, daoService }) => {
      return await daoService.getTreasuryRewardsRoundClaims(body);
    },
    {
      body: getTreasuryRewardsRoundClaimsRequest,
      response: getTreasuryRewardsRoundClaimsResponse,
    },
  );
};
