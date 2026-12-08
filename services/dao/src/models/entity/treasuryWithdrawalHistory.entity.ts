import mongoose, { Schema, Types } from 'mongoose';
import type { InferRawDocType } from 'mongoose';

const treasuryWithdrawalHistorySchemaDefinition = {
  to: {
    type: String,
    required: true,
    trim: true,
  },
  token: {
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

const treasuryWithdrawalHistorySchema = new Schema(treasuryWithdrawalHistorySchemaDefinition, {
  timestamps: { currentTime: () => Math.floor(Date.now() / 1000) },
});

treasuryWithdrawalHistorySchema.index({ transactionHash: 1, logIndex: 1 }, { unique: true });
treasuryWithdrawalHistorySchema.index({ to: 1, createdAt: -1 });
treasuryWithdrawalHistorySchema.index({ chainId: 1, blockNumber: 1 });

export type ITreasuryWithdrawalHistoryEntity = InferRawDocType<typeof treasuryWithdrawalHistorySchemaDefinition> & {
  _id: Types.ObjectId;
};
export const TreasuryWithdrawalHistoryEntity = mongoose.model(
  'TreasuryWithdrawalHistory',
  treasuryWithdrawalHistorySchema,
);
