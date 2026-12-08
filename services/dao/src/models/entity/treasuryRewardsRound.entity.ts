import mongoose, { Schema, Types } from 'mongoose';
import type { InferRawDocType } from 'mongoose';

const treasuryRewardsRoundSchemaDefinition = {
  roundId: {
    type: String,
    required: true,
    trim: true,
  },
  token: {
    type: String,
    required: true,
    trim: true,
  },
  totalTokenAmount: {
    type: mongoose.Schema.Types.Decimal128,
    required: true,
  },
  totalPointsAmount: {
    type: mongoose.Schema.Types.Decimal128,
    required: true,
  },
  burnedPointsAmount: {
    type: mongoose.Schema.Types.Decimal128,
    required: true,
    default: () => mongoose.Types.Decimal128.fromString('0'),
  },
  deadline: {
    type: Number,
    required: true,
  },
  isStoped: {
    type: Boolean,
    required: true,
    default: false,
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

const treasuryRewardsRoundSchema = new Schema(treasuryRewardsRoundSchemaDefinition, {
  timestamps: { currentTime: () => Math.floor(Date.now() / 1000) },
});

treasuryRewardsRoundSchema.index({ chainId: 1, roundId: 1 }, { unique: true });
treasuryRewardsRoundSchema.index({ token: 1 });
treasuryRewardsRoundSchema.index({ isStoped: 1 });
treasuryRewardsRoundSchema.index({ deadline: 1 });

export type ITreasuryRewardsRoundEntity = InferRawDocType<typeof treasuryRewardsRoundSchemaDefinition> & {
  _id: Types.ObjectId;
};
export const TreasuryRewardsRoundEntity = mongoose.model('TreasuryRewardsRound', treasuryRewardsRoundSchema);
