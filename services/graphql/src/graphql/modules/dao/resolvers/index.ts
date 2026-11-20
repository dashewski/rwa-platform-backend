import type { Resolvers } from '../../../generated/types';
import { getDaoUsers } from './queries/getDaoUsers';
import { getPlatformTokenTransfers } from './queries/getPlatformTokenTransfers';
import { getStakingHistory } from './queries/getStakingHistory';
import { getProposals } from './queries/getProposals';
import { getProposalVotes } from './queries/getProposalVotes';
import { getTimelockTasks } from './queries/getTimelockTasks';
import { getTreasuryWithdrawals } from './queries/getTreasuryWithdrawals';
import { getTreasuryRewardsRounds } from './queries/getTreasuryRewardsRounds';
import { getTreasuryRewardsRoundClaims } from './queries/getTreasuryRewardsRoundClaims';

export const daoResolvers: Resolvers = {
  Query: {
    getDaoUsers,
    getPlatformTokenTransfers,
    getStakingHistory,
    getProposals,
    getProposalVotes,
    getTimelockTasks,
    getTreasuryWithdrawals,
    getTreasuryRewardsRounds,
    getTreasuryRewardsRoundClaims,
  },
  Mutation: {},
};
