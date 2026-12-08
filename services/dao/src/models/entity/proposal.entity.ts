import mongoose, { Schema, Types } from 'mongoose';
import type { InferRawDocType } from 'mongoose';

const proposalSchemaDefinition = {
  proposalId: {
    type: String,
    required: true,
    trim: true,
  },
  proposer: {
    type: String,
    required: true,
    trim: true,
  },
  target: {
    type: String,
    required: true,
    trim: true,
  },
  data: {
    type: String,
    required: true,
  },
  description: {
    type: String,
    required: true,
  },
  creationTime: {
    type: Number,
    required: true,
  },
  endTime: {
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

const proposalSchema = new Schema(proposalSchemaDefinition, {
  timestamps: { currentTime: () => Math.floor(Date.now() / 1000) },
});

proposalSchema.index({ chainId: 1, proposalId: 1 }, { unique: true });
proposalSchema.index({ chainId: 1, proposer: 1 });
proposalSchema.index({ executed: 1 });
proposalSchema.index({ cancelled: 1 });
proposalSchema.index({ createdAt: -1 });

export type IProposalEntity = InferRawDocType<typeof proposalSchemaDefinition> & {
  _id: Types.ObjectId;
};
export const ProposalEntity = mongoose.model('Proposal', proposalSchema);
