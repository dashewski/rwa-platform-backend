import { Elysia } from 'elysia';
import type { ServicesPlugin } from '../plugins/services.plugin';
import { getProposalVotesRequest, getProposalVotesResponse } from '../models/validation/dao.validation';

// Private endpoint
export const getProposalVotesController = (servicesPlugin: ServicesPlugin) => {
  return new Elysia({ name: 'getProposalVotesController' }).use(servicesPlugin).post(
    '/getProposalVotes',
    async ({ body, daoService }) => {
      return await daoService.getProposalVotes(body);
    },
    {
      body: getProposalVotesRequest,
      response: getProposalVotesResponse,
    },
  );
};
