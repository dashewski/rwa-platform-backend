import mongoose, { Schema, Types } from 'mongoose';
import type { InferRawDocType } from 'mongoose';

const proposalVoteSchemaDefinition = {
  proposalId: {
    type: String,
    required: true,
    trim: true,
  },
  voter: {
    type: String,
    required: true,
    trim: true,
  },
  support: {
    type: Boolean,
    required: true,
  },
  weight: {
    type: mongoose.Schema.Types.Decimal128,
    required: true,
  },
  reason: {
    type: String,
    default: '',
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

const proposalVoteSchema = new Schema(proposalVoteSchemaDefinition, {
  timestamps: { currentTime: () => Math.floor(Date.now() / 1000) },
});

proposalVoteSchema.index({ chainId: 1, proposalId: 1, voter: 1 }, { unique: true });
proposalVoteSchema.index({ voter: 1, createdAt: -1 });
proposalVoteSchema.index({ transactionHash: 1, logIndex: 1 }, { unique: true });

export type IProposalVoteEntity = InferRawDocType<typeof proposalVoteSchemaDefinition> & {
  _id: Types.ObjectId;
};
export const ProposalVoteEntity = mongoose.model('ProposalVote', proposalVoteSchema);
