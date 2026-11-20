import type { Resolvers } from '../../../generated/types';
import { getProtocolFees } from './queries/getProtocolFees';
import { getReferrals } from './queries/getReferrals';
import { getReferrerBalances } from './queries/getReferrerBalances';
import { getReferrerRewards } from './queries/getReferrerRewards';
import { getReferrerWithdrawals } from './queries/getReferrerWithdrawals';
import { getUserFees } from './queries/getUserFees';
import { registerReferral } from './mutations/registerReferral';
import { createReferrerWithdrawTask } from './mutations/createReferrerWithdrawTask';

export const loyaltyResolvers: Resolvers = {
  Query: {
    getProtocolFees,
    getReferrals,
    getReferrerBalances,
    getReferrerRewards,
    getReferrerWithdrawals,
    getUserFees,
  },
  Mutation: {
    registerReferral,
    createReferrerWithdrawTask,
  },
};
