import { t } from 'elysia';

/*
 * Staking history type enum
 */
export const StakingHistoryTypeList = ['stake', 'unstake'] as const;

export const stakingHistoryTypeSchema = t.Union([t.Literal('stake'), t.Literal('unstake')]);

export type StakingHistoryType = typeof stakingHistoryTypeSchema.static;
