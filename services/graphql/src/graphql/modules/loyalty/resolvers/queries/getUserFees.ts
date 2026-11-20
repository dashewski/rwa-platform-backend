import { AppError } from '@shared/errors/app-errors';
import type { QueryResolvers } from '../../../../generated/types';

export const getUserFees: QueryResolvers['getUserFees'] = async (_parent, { input }, { clients }) => {
  const response = await clients.loyaltyClient.getUserFees.post({
    userWallet: input.userWallet,
    chainId: input.chainId,
    feesTokenAddress: input.feesTokenAddress,
  });

  if (response.error) {
    throw new AppError({ message: 'Failed to get user fees', statusCode: 502, code: 'BAD_GATEWAY' });
  }

  const { data } = response;

  return data;
};
