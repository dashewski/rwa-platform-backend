import mongoose, { Schema, Types } from 'mongoose';
import type { InferRawDocType } from 'mongoose';

const platformTokenTransferSchemaDefinition = {
  from: {
    type: String,
    required: true,
    trim: true,
  },
  to: {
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

const platformTokenTransferSchema = new Schema(platformTokenTransferSchemaDefinition, {
  timestamps: { currentTime: () => Math.floor(Date.now() / 1000) },
});

platformTokenTransferSchema.index({ from: 1, createdAt: -1 });
platformTokenTransferSchema.index({ to: 1, createdAt: -1 });
platformTokenTransferSchema.index({ transactionHash: 1, logIndex: 1 }, { unique: true });
platformTokenTransferSchema.index({ tokenAddress: 1, chainId: 1 });
platformTokenTransferSchema.index({ chainId: 1, blockNumber: 1 });

export type IPlatformTokenTransferEntity = InferRawDocType<typeof platformTokenTransferSchemaDefinition> & {
  _id: Types.ObjectId;
};
export const PlatformTokenTransferEntity = mongoose.model('PlatformTokenTransfer', platformTokenTransferSchema);
