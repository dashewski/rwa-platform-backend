import mongoose, { Schema, Types, type InferRawDocType } from 'mongoose';

const referrerRewardSchemaDefinition = {
  referrerWallet: {
    type: String,
    required: true,
    trim: true,
  },
  referrerId: {
    type: String,
    required: true,
    trim: true,
  },
  chainId: {
    type: String,
    required: true,
    trim: true,
  },
  tokenAddress: {
    type: String,
    required: true,
    trim: true,
  },
  referralWallet: {
    type: String,
    required: true,
    trim: true,
  },
  amount: {
    type: mongoose.Schema.Types.Decimal128,
    required: true,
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

const referrerRewardSchema = new Schema(referrerRewardSchemaDefinition, {
  timestamps: { currentTime: () => Math.floor(Date.now() / 1000) },
});

referrerRewardSchema.index({ transactionHash: 1, logIndex: 1, chainId: 1 }, { unique: true });
referrerRewardSchema.index({ referrerWallet: 1, createdAt: -1 });
referrerRewardSchema.index({ referrerId: 1 });
referrerRewardSchema.index({ referralWallet: 1 });
referrerRewardSchema.index({ referrerWallet: 1, chainId: 1, tokenAddress: 1 });
referrerRewardSchema.index({ blockNumber: -1 });

export type IReferrerRewardEntity = InferRawDocType<typeof referrerRewardSchemaDefinition> & {
  _id: Types.ObjectId;
};

export const ReferrerRewardEntity = mongoose.model('ReferrerReward', referrerRewardSchema);
