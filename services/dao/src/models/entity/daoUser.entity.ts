import mongoose, { Schema, Types } from 'mongoose';
import type { InferRawDocType } from 'mongoose';

const daoUserSchemaDefinition = {
  user: {
    type: String,
    required: true,
    trim: true,
  },
  platformTokenBalance: {
    type: mongoose.Schema.Types.Decimal128,
    required: true,
    default: () => mongoose.Types.Decimal128.fromString('0'),
  },
  platformTokenStakedAmount: {
    type: mongoose.Schema.Types.Decimal128,
    required: true,
    default: () => mongoose.Types.Decimal128.fromString('0'),
  },
  stakingLockTimestamp: {
    type: Number,
    required: true,
    default: 0,
  },
  nowStakeTime: {
    type: Number,
    required: true,
    default: 0,
  },
  accruedPoints: {
    type: mongoose.Schema.Types.Decimal128,
    required: true,
    default: () => mongoose.Types.Decimal128.fromString('0'),
  },
  burnedPoints: {
    type: mongoose.Schema.Types.Decimal128,
    required: true,
    default: () => mongoose.Types.Decimal128.fromString('0'),
  },
  chainId: {
    type: String,
    required: true,
    trim: true,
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

const daoUserSchema = new Schema(daoUserSchemaDefinition, {
  timestamps: { currentTime: () => Math.floor(Date.now() / 1000) },
});

daoUserSchema.index({ chainId: 1, user: 1 }, { unique: true });
daoUserSchema.index({ user: 1 });

export type IDaoUserEntity = InferRawDocType<typeof daoUserSchemaDefinition> & {
  _id: Types.ObjectId;
};
export const DaoUserEntity = mongoose.model('DaoUser', daoUserSchema);
