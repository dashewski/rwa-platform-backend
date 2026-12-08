import mongoose, { Schema, Types } from 'mongoose';
import type { InferRawDocType } from 'mongoose';

const treasuryRewardsRoundClaimSchemaDefinition = {
  roundId: {
    type: String,
    required: true,
    trim: true,
  },
  user: {
    type: String,
    required: true,
    trim: true,
  },
  token: {
    type: String,
    required: true,
    trim: true,
  },
  burned: {
    type: mongoose.Schema.Types.Decimal128,
    required: true,
  },
  paid: {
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

const treasuryRewardsRoundClaimSchema = new Schema(treasuryRewardsRoundClaimSchemaDefinition, {
  timestamps: { currentTime: () => Math.floor(Date.now() / 1000) },
});

treasuryRewardsRoundClaimSchema.index({ transactionHash: 1, logIndex: 1 }, { unique: true });
treasuryRewardsRoundClaimSchema.index({ chainId: 1, roundId: 1 });
treasuryRewardsRoundClaimSchema.index({ user: 1, createdAt: -1 });

export type ITreasuryRewardsRoundClaimEntity = InferRawDocType<typeof treasuryRewardsRoundClaimSchemaDefinition> & {
  _id: Types.ObjectId;
};
export const TreasuryRewardsRoundClaimEntity = mongoose.model(
  'TreasuryRewardsRoundClaim',
  treasuryRewardsRoundClaimSchema,
);
