import mongoose, { Schema, Types, type InferRawDocType } from 'mongoose';

const referrerBalanceSchemaDefinition = {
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
  totalRewardAmount: {
    type: mongoose.Schema.Types.Decimal128,
    default: 0,
  },
  totalWithdrawnAmount: {
    type: mongoose.Schema.Types.Decimal128,
    default: 0,
  },
  taskId: {
    type: String,
    trim: true,
  },
  taskAmount: {
    type: String,
    trim: true,
  },
  taskExpiredAt: {
    type: Number,
  },
  taskCooldown: {
    type: Number,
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

const referrerBalanceSchema = new Schema(referrerBalanceSchemaDefinition, {
  timestamps: { currentTime: () => Math.floor(Date.now() / 1000) },
});

referrerBalanceSchema.index({ referrerWallet: 1 });
referrerBalanceSchema.index({ referrerId: 1 });
referrerBalanceSchema.index({ tokenAddress: 1 });
referrerBalanceSchema.index(
  { referrerWallet: 1, referrerId: 1, chainId: 1, tokenAddress: 1 },
  { unique: true },
);
referrerBalanceSchema.index({ taskId: 1 });
referrerBalanceSchema.index({ createdAt: -1 });

export type IReferrerBalanceEntity = InferRawDocType<typeof referrerBalanceSchemaDefinition> & {
  _id: Types.ObjectId;
};

export const ReferrerBalanceEntity = mongoose.model('ReferrerBalance', referrerBalanceSchema);
