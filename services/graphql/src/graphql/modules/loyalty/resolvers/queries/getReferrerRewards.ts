import { AppError } from '@shared/errors/app-errors';
import type { QueryResolvers } from '../../../../generated/types';

export const getReferrerRewards: QueryResolvers['getReferrerRewards'] = async (_parent, { input }, { clients }) => {
  const response = await clients.loyaltyClient.getReferrerRewards.post({
    filter: input?.filter || {},
    sort: input?.sort || {},
    limit: input?.limit,
    offset: input?.offset,
  });

  if (response.error) {
    throw new AppError({ message: 'Failed to get referrer rewards', statusCode: 502, code: 'BAD_GATEWAY' });
  }

  const { data } = response;

  return data;
};
