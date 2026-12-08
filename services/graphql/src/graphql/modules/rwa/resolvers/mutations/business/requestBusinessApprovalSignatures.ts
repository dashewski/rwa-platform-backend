import { AppError } from '@shared/errors/app-errors';
import type { MutationResolvers } from '../../../../../generated/types';

export const requestBusinessApprovalSignatures: MutationResolvers['requestBusinessApprovalSignatures'] = async (
  _parent,
  { input },
  { services, clients, user },
) => {
  if (!user) {
    throw new AppError({
      message: 'Authentication required',
      statusCode: 401,
      code: 'UNAUTHORIZED',
    });
  }

  // Get business first to check permissions
  const businessResponse = await clients.rwaClient.getBusiness.post({
    id: input.id,
  });

  if (businessResponse.error) {
    throw new AppError({
      message: 'Failed to get business data',
      statusCode: 502,
      code: 'BAD_GATEWAY',
    });
  }

  const business = businessResponse.data;

  await services.ownership.checkOwnership({
    userId: user.id,
    ownerId: business.ownerId,
    ownerType: business.ownerType,
    permission: 'deploy',
  });

  // Wallet inputs are deprecated and ignored: the owner wallet is derived from the entity owner,
  // the deployer is the authenticated user.
  const ownerWallet = await services.ownership.getOwnerWallet({
    user,
    ownerId: business.ownerId,
    ownerType: business.ownerType,
  });

  // The fee token arrives from clients that may send a checksummed address; loyalty
  // validates the lowercase form, so normalise here instead of trusting the caller.
  const feesTokenAddress = input.feesTokenAddress.toLowerCase();

  const feesResponse = await clients.loyaltyClient.getUserFees.post({
    userWallet: user.wallet,
    chainId: business.chainId,
    feesTokenAddress,
  });

  if (feesResponse.error) {
    // 4xx from loyalty is a client problem (e.g. UNSUPPORTED_FEE_TOKEN); pass it through
    // instead of masking it as an upstream failure.
    if (feesResponse.status < 500) {
      const upstreamError = feesResponse.error.value as { error?: { code?: string; message?: string } } | undefined;

      throw new AppError({
        message: upstreamError?.error?.message ?? 'Unsupported fee token',
        statusCode: feesResponse.status,
        code: upstreamError?.error?.code ?? 'UNSUPPORTED_FEE_TOKEN',
      });
    }

    throw new AppError({
      message: 'Failed to get user fees',
      statusCode: 502,
      code: 'BAD_GATEWAY',
    });
  }

  // The client quotes the fee it showed the user; recompute and reject a mismatch.
  // The transaction would go through with the server-side value anyway, but then the
  // user would pay an amount they never saw.
  if (feesResponse.data.createRWAFee !== input.createRWAFee) {
    throw new AppError({
      message: 'Fee changed, please retry',
      statusCode: 409,
      code: 'FEE_CHANGED',
    });
  }

  const response = await clients.rwaClient.requestBusinessApprovalSignatures.post({
    id: input.id,
    ownerWallet,
    deployerWallet: user.wallet,
    createRWAFee: feesResponse.data.createRWAFee,
    deployFeeToken: feesTokenAddress,
  });

  if (response.error) {
    throw new AppError({
      message: 'Failed to request business approval signatures',
      statusCode: 502,
      code: 'BAD_GATEWAY',
    });
  }

  const { data } = response;

  return data;
};
