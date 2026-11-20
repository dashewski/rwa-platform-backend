import mongoose, { Schema, Types, type InferRawDocType } from 'mongoose';

const userFeesSchemaDefinition = {
  userWallet: {
    type: String,
    required: true,
    trim: true,
  },
  chainId: {
    type: String,
    required: true,
    trim: true,
  },
  feesTokenAddress: {
    type: String,
    required: true,
    trim: true,
  },
  totalProtocolFees: {
    type: mongoose.Schema.Types.Decimal128,
    default: 0,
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

const userFeesSchema = new Schema(userFeesSchemaDefinition, {
  timestamps: { currentTime: () => Math.floor(Date.now() / 1000) },
});

userFeesSchema.index({ userWallet: 1, chainId: 1, feesTokenAddress: 1 }, { unique: true });
userFeesSchema.index({ totalProtocolFees: -1 });
userFeesSchema.index({ createdAt: -1 });

export type IUserFeesEntity = InferRawDocType<typeof userFeesSchemaDefinition> & {
  _id: Types.ObjectId;
};

export const UserFeesEntity = mongoose.model('UserFees', userFeesSchema);
