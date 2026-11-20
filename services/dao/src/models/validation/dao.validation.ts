import { t } from 'elysia';
import { stakingHistoryTypeSchema } from '../shared/enums.model';

/*
 * Entity schemas
 */
export const daoUserSchema = t.Object({
  id: t.String(),
  user: t.String(),
  platformTokenBalance: t.String(),
  platformTokenStakedAmount: t.String(),
  stakingLockTimestamp: t.Number(),
  accruedPoints: t.String(),
  burnedPoints: t.String(),
  currentPoints: t.String(),
  totalPoints: t.String(),
  availablePoints: t.String(),
  votingPower: t.String(),
  chainId: t.String(),
  createdAt: t.Number(),
  updatedAt: t.Number(),
});

export const platformTokenTransferSchema = t.Object({
  id: t.String(),
  from: t.String(),
  to: t.String(),
  tokenAddress: t.String(),
  amount: t.String(),
  chainId: t.String(),
  transactionHash: t.String(),
  logIndex: t.Number(),
  blockNumber: t.Number(),
  createdAt: t.Number(),
  updatedAt: t.Number(),
});

export const stakingHistorySchema = t.Object({
  id: t.String(),
  staker: t.String(),
  type: stakingHistoryTypeSchema,
  amount: t.String(),
  newVotingPower: t.String(),
  chainId: t.String(),
  transactionHash: t.String(),
  logIndex: t.Number(),
  blockNumber: t.Number(),
  createdAt: t.Number(),
  updatedAt: t.Number(),
});

export const proposalSchema = t.Object({
  id: t.String(),
  proposalId: t.String(),
  proposer: t.String(),
  target: t.String(),
  data: t.String(),
  description: t.String(),
  creationTime: t.Number(),
  endTime: t.Number(),
  executed: t.Boolean(),
  cancelled: t.Boolean(),
  chainId: t.String(),
  transactionHash: t.String(),
  logIndex: t.Number(),
  blockNumber: t.Number(),
  createdAt: t.Number(),
  updatedAt: t.Number(),
});

export const proposalVoteSchema = t.Object({
  id: t.String(),
  proposalId: t.String(),
  voter: t.String(),
  support: t.Boolean(),
  weight: t.String(),
  reason: t.String(),
  chainId: t.String(),
  transactionHash: t.String(),
  logIndex: t.Number(),
  blockNumber: t.Number(),
  createdAt: t.Number(),
  updatedAt: t.Number(),
});

export const timelockTaskSchema = t.Object({
  id: t.String(),
  target: t.String(),
  data: t.String(),
  eta: t.Number(),
  executed: t.Boolean(),
  cancelled: t.Boolean(),
  chainId: t.String(),
  creationTx: t.String(),
  creationBlockNumber: t.Number(),
  creationLogIndex: t.Number(),
  executeTx: t.Optional(t.String()),
  executeBlockNumber: t.Optional(t.Number()),
  executeLogIndex: t.Optional(t.Number()),
  cancelledTx: t.Optional(t.String()),
  cancelledBlockNumber: t.Optional(t.Number()),
  cancelledLogIndex: t.Optional(t.Number()),
  createdAt: t.Number(),
  updatedAt: t.Number(),
});

export const treasuryWithdrawalHistorySchema = t.Object({
  id: t.String(),
  to: t.String(),
  token: t.String(),
  isNative: t.Boolean(),
  amount: t.String(),
  chainId: t.String(),
  transactionHash: t.String(),
  logIndex: t.Number(),
  blockNumber: t.Number(),
  createdAt: t.Number(),
  updatedAt: t.Number(),
});

export const treasuryRewardsRoundSchema = t.Object({
  id: t.String(),
  roundId: t.String(),
  token: t.String(),
  totalTokenAmount: t.String(),
  totalPointsAmount: t.String(),
  burnedPointsAmount: t.String(),
  deadline: t.Number(),
  isStoped: t.Boolean(),
  chainId: t.String(),
  transactionHash: t.String(),
  logIndex: t.Number(),
  blockNumber: t.Number(),
  createdAt: t.Number(),
  updatedAt: t.Number(),
});

export const treasuryRewardsRoundClaimSchema = t.Object({
  id: t.String(),
  roundId: t.String(),
  user: t.String(),
  token: t.String(),
  burned: t.String(),
  paid: t.String(),
  chainId: t.String(),
  transactionHash: t.String(),
  logIndex: t.Number(),
  blockNumber: t.Number(),
  createdAt: t.Number(),
  updatedAt: t.Number(),
});

/*
 * Shared read request
 */
const readRequest = t.Object({
  filter: t.Optional(t.Record(t.String(), t.Any())),
  sort: t.Optional(t.Record(t.String(), t.Union([t.Literal('asc'), t.Literal('desc')]))),
  limit: t.Optional(t.Number()),
  offset: t.Optional(t.Number()),
});

/*
 * Get dao users
 */
export const getDaoUsersRequest = readRequest;
export const getDaoUsersResponse = t.Array(daoUserSchema);

/*
 * Get platform token transfers
 */
export const getPlatformTokenTransfersRequest = readRequest;
export const getPlatformTokenTransfersResponse = t.Array(platformTokenTransferSchema);

/*
 * Get staking history
 */
export const getStakingHistoryRequest = readRequest;
export const getStakingHistoryResponse = t.Array(stakingHistorySchema);

/*
 * Get proposals
 */
export const getProposalsRequest = readRequest;
export const getProposalsResponse = t.Array(proposalSchema);

/*
 * Get proposal votes
 */
export const getProposalVotesRequest = readRequest;
export const getProposalVotesResponse = t.Array(proposalVoteSchema);

/*
 * Get timelock tasks
 */
export const getTimelockTasksRequest = readRequest;
export const getTimelockTasksResponse = t.Array(timelockTaskSchema);

/*
 * Get treasury withdrawals
 */
export const getTreasuryWithdrawalsRequest = readRequest;
export const getTreasuryWithdrawalsResponse = t.Array(treasuryWithdrawalHistorySchema);

/*
 * Get treasury rewards rounds
 */
export const getTreasuryRewardsRoundsRequest = readRequest;
export const getTreasuryRewardsRoundsResponse = t.Array(treasuryRewardsRoundSchema);

/*
 * Get treasury rewards round claims
 */
export const getTreasuryRewardsRoundClaimsRequest = readRequest;
export const getTreasuryRewardsRoundClaimsResponse = t.Array(treasuryRewardsRoundClaimSchema);
