import mongoose, { Schema, Types, type InferRawDocType } from 'mongoose';

const protocolFeesSchemaDefinition = {
  eventType: {
    type: String,
    required: true,
    trim: true,
  },
  chainId: {
    type: String,
    required: true,
    trim: true,
  },
  userWallet: {
    type: String,
    required: true,
    trim: true,
  },
  feeToken: {
    type: String,
    required: true,
    trim: true,
  },
  poolAddress: {
    type: String,
    trim: true,
  },
  rwaAddress: {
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

const protocolFeesSchema = new Schema(protocolFeesSchemaDefinition, {
  timestamps: { currentTime: () => Math.floor(Date.now() / 1000) },
});

protocolFeesSchema.index({ transactionHash: 1, logIndex: 1, chainId: 1 }, { unique: true });
protocolFeesSchema.index({ eventType: 1 });
protocolFeesSchema.index({ userWallet: 1 });
protocolFeesSchema.index({ feeToken: 1 });
protocolFeesSchema.index({ poolAddress: 1 });
protocolFeesSchema.index({ rwaAddress: 1 });
protocolFeesSchema.index({ blockNumber: -1 });
protocolFeesSchema.index({ createdAt: -1 });
protocolFeesSchema.index({ eventType: 1, userWallet: 1, createdAt: -1 });

export type IProtocolFeesEntity = InferRawDocType<typeof protocolFeesSchemaDefinition> & {
  _id: Types.ObjectId;
};

export const ProtocolFeesEntity = mongoose.model('ProtocolFees', protocolFeesSchema);
