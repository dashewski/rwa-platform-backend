import mongoose, { Schema, Types } from 'mongoose';
import type { InferRawDocType } from 'mongoose';

const timelockTaskSchemaDefinition = {
  target: {
    type: String,
    required: true,
    trim: true,
  },
  data: {
    type: String,
    required: true,
  },
  eta: {
    type: Number,
    required: true,
  },
  executed: {
    type: Boolean,
    required: true,
    default: false,
  },
  cancelled: {
    type: Boolean,
    required: true,
    default: false,
  },
  chainId: {
    type: String,
    required: true,
    trim: true,
  },
  creationTx: {
    type: String,
    required: true,
    trim: true,
  },
  creationBlockNumber: {
    type: Number,
    required: true,
  },
  creationLogIndex: {
    type: Number,
    required: true,
  },
  executeTx: {
    type: String,
    trim: true,
  },
  executeBlockNumber: {
    type: Number,
  },
  executeLogIndex: {
    type: Number,
  },
  cancelledTx: {
    type: String,
    trim: true,
  },
  cancelledBlockNumber: {
    type: Number,
  },
  cancelledLogIndex: {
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

const timelockTaskSchema = new Schema(timelockTaskSchemaDefinition, {
  timestamps: { currentTime: () => Math.floor(Date.now() / 1000) },
});

timelockTaskSchema.index({ chainId: 1, creationTx: 1, creationLogIndex: 1 }, { unique: true });
timelockTaskSchema.index({ chainId: 1, target: 1, eta: 1 });
timelockTaskSchema.index({ executed: 1 });
timelockTaskSchema.index({ cancelled: 1 });
timelockTaskSchema.index({ eta: 1 });
timelockTaskSchema.index({ createdAt: -1 });

export type ITimelockTaskEntity = InferRawDocType<typeof timelockTaskSchemaDefinition> & {
  _id: Types.ObjectId;
};
export const TimelockTaskEntity = mongoose.model('TimelockTask', timelockTaskSchema);
