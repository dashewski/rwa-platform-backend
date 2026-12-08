import { t } from 'elysia';

/*
 * Entity schemas
 */
export const protocolFeesSchema = t.Object({
  id: t.String(),
  eventType: t.String(),
  chainId: t.String(),
  userWallet: t.String(),
  feeToken: t.String(),
  poolAddress: t.Optional(t.String()),
  rwaAddress: t.String(),
  amount: t.String(),
  transactionHash: t.String(),
  logIndex: t.Number(),
  blockNumber: t.Number(),
  createdAt: t.Number(),
  updatedAt: t.Number(),
});

export const referralSchema = t.Object({
  id: t.String(),
  userWallet: t.String(),
  userId: t.String(),
  referrerWallet: t.Optional(t.String()),
  referrerId: t.Optional(t.String()),
  createdAt: t.Number(),
  updatedAt: t.Number(),
});

export const referrerBalanceSchema = t.Object({
  id: t.String(),
  referrerWallet: t.String(),
  referrerId: t.String(),
  chainId: t.String(),
  tokenAddress: t.String(),
  totalRewardAmount: t.String(),
  totalWithdrawnAmount: t.String(),
  approvalSignaturesTaskId: t.Optional(t.String()),
  taskAmount: t.Optional(t.String()),
  approvalSignaturesTaskExpired: t.Optional(t.Number()),
  approvalSignaturesTaskAvailableAt: t.Number(),
  createdAt: t.Number(),
  updatedAt: t.Number(),
});

export const referrerRewardSchema = t.Object({
  id: t.String(),
  referrerWallet: t.String(),
  referrerId: t.String(),
  referralWallet: t.String(),
  chainId: t.String(),
  tokenAddress: t.String(),
  amount: t.String(),
  transactionHash: t.String(),
  logIndex: t.Number(),
  blockNumber: t.Number(),
  createdAt: t.Number(),
  updatedAt: t.Number(),
});

export const referrerWithdrawalSchema = t.Object({
  id: t.String(),
  referrerWallet: t.String(),
  referrerId: t.String(),
  chainId: t.String(),
  tokenAddress: t.String(),
  amount: t.String(),
  transactionHash: t.String(),
  logIndex: t.Number(),
  blockNumber: t.Number(),
  createdAt: t.Number(),
  updatedAt: t.Number(),
});

/*
 * Get protocol fees
 */
export const getProtocolFeesRequest = t.Object({
  filter: t.Optional(t.Record(t.String(), t.Any())),
  sort: t.Optional(t.Record(t.String(), t.Union([t.Literal('asc'), t.Literal('desc')]))),
  limit: t.Optional(t.Number()),
  offset: t.Optional(t.Number()),
});
export const getProtocolFeesResponse = t.Array(protocolFeesSchema);

/*
 * Get referrals
 */
export const getReferralsRequest = t.Object({
  filter: t.Optional(t.Record(t.String(), t.Any())),
  sort: t.Optional(t.Record(t.String(), t.Union([t.Literal('asc'), t.Literal('desc')]))),
  limit: t.Optional(t.Number()),
  offset: t.Optional(t.Number()),
});
export const getReferralsResponse = t.Array(referralSchema);

/*
 * Register referral
 */
export const registerReferralRequest = t.Object({
  userWallet: t.String({ pattern: '^0x[a-f0-9]{40}$' }),
  userId: t.String(),
  referrerWallet: t.Optional(t.String({ pattern: '^0x[a-f0-9]{40}$' })),
  referrerId: t.Optional(t.String()),
});
export const registerReferralResponse = referralSchema;

/*
 * Get referrer balances
 */
export const getReferrerBalancesRequest = t.Object({
  filter: t.Optional(t.Record(t.String(), t.Any())),
  sort: t.Optional(t.Record(t.String(), t.Union([t.Literal('asc'), t.Literal('desc')]))),
  limit: t.Optional(t.Number()),
  offset: t.Optional(t.Number()),
});
export const getReferrerBalancesResponse = t.Array(referrerBalanceSchema);

/*
 * Get referrer rewards
 */
export const getReferrerRewardsRequest = t.Object({
  filter: t.Optional(t.Record(t.String(), t.Any())),
  sort: t.Optional(t.Record(t.String(), t.Union([t.Literal('asc'), t.Literal('desc')]))),
  limit: t.Optional(t.Number()),
  offset: t.Optional(t.Number()),
});
export const getReferrerRewardsResponse = t.Array(referrerRewardSchema);

/*
 * Get referrer withdrawals
 */
export const getReferrerWithdrawalsRequest = t.Object({
  filter: t.Optional(t.Record(t.String(), t.Any())),
  sort: t.Optional(t.Record(t.String(), t.Union([t.Literal('asc'), t.Literal('desc')]))),
  limit: t.Optional(t.Number()),
  offset: t.Optional(t.Number()),
});
export const getReferrerWithdrawalsResponse = t.Array(referrerWithdrawalSchema);

/*
 * Request claim signatures
 */
export const createReferrerWithdrawTaskRequest = t.Object({
  referrerWallet: t.String({ pattern: '^0x[a-f0-9]{40}$' }),
  referrerId: t.String(),
  chainId: t.String(),
  tokenAddress: t.String({ pattern: '^0x[a-f0-9]{40}$' }),
  amount: t.String({ pattern: '^[1-9][0-9]*$' }),
});
export const createReferrerWithdrawTaskResponse = referrerBalanceSchema;

/*
 * Get user fees
 */
export const getUserFeesRequest = t.Object({
  userWallet: t.String({ pattern: '^0x[a-f0-9]{40}$' }),
  chainId: t.String(),
  feesTokenAddress: t.String({ pattern: '^0x[a-f0-9]{40}$' }),
});
export const getUserFeesResponse = t.Object({
  userWallet: t.String(),
  chainId: t.String(),
  feesTokenAddress: t.String(),
  totalProtocolFees: t.String(),
  createRWAFee: t.String(),
  createPoolFeeRatio: t.String(),
});
