import mongoose, { Schema, Types } from 'mongoose';
import type { InferRawDocType } from 'mongoose';
import { StakingHistoryTypeList } from '../shared/enums.model';

const stakingHistorySchemaDefinition = {
  staker: {
    type: String,
    required: true,
    trim: true,
  },
  type: {
    type: String,
    required: true,
    enum: StakingHistoryTypeList,
  },
  amount: {
    type: mongoose.Schema.Types.Decimal128,
    required: true,
  },
  newVotingPower: {
    type: mongoose.Schema.Types.Decimal128,
    required: true,
  },
  chainId: {
    type: String,
    required: true,
    trim: true,
  },
  transactionHash: {
    type: String,
    required: true,
    trim: true,
  },
  logIndex: {
    type: Number,
    required: true,
  },
  blockNumber: {
    type: Number,
    required: true,
  },
  createdAt: {
    type: Number,
    default: () => Math.floor(Date.now() / 1000),
  },
  updatedAt: {
    type: Number,
    default: () => Math.floor(Date.now() / 1000),
  },
} as const;

const stakingHistorySchema = new Schema(stakingHistorySchemaDefinition, {
  timestamps: { currentTime: () => Math.floor(Date.now() / 1000) },
});

stakingHistorySchema.index({ staker: 1, createdAt: -1 });
stakingHistorySchema.index({ transactionHash: 1, logIndex: 1 }, { unique: true });
stakingHistorySchema.index({ chainId: 1, staker: 1 });
stakingHistorySchema.index({ chainId: 1, blockNumber: 1 });

export type IStakingHistoryEntity = InferRawDocType<typeof stakingHistorySchemaDefinition> & {
  _id: Types.ObjectId;
};
export const StakingHistoryEntity = mongoose.model('StakingHistory', stakingHistorySchema);
