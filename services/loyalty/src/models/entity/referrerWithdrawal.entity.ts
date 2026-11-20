import mongoose, { Schema, Types, type InferRawDocType } from 'mongoose';

const referrerWithdrawalSchemaDefinition = {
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

const referrerWithdrawalSchema = new Schema(referrerWithdrawalSchemaDefinition, {
  timestamps: { currentTime: () => Math.floor(Date.now() / 1000) },
});

referrerWithdrawalSchema.index({ transactionHash: 1, logIndex: 1, chainId: 1 }, { unique: true });
referrerWithdrawalSchema.index({ referrerWallet: 1, createdAt: -1 });
referrerWithdrawalSchema.index({ referrerId: 1 });
referrerWithdrawalSchema.index({ referrerWallet: 1, chainId: 1, tokenAddress: 1 });
referrerWithdrawalSchema.index({ blockNumber: -1 });

export type IReferrerWithdrawalEntity = InferRawDocType<typeof referrerWithdrawalSchemaDefinition> & {
  _id: Types.ObjectId;
};

export const ReferrerWithdrawalEntity = mongoose.model('ReferrerWithdrawal', referrerWithdrawalSchema);
