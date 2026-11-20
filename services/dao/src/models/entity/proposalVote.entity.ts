import mongoose, { Schema, Types } from 'mongoose';
import type { InferRawDocType } from 'mongoose';

const proposalVoteSchemaDefinition = {
  /** Номер предложения, за которое голосовали, из Governance_VoteCast.proposalId. */
  proposalId: {
    type: String,
    required: true,
    trim: true,
  },
  /** Кто голосовал, из события. */
  voter: {
    type: String,
    required: true,
    trim: true,
  },
  /** Направление голоса: true - за, false - против. */
  support: {
    type: Boolean,
    required: true,
  },
  /** Вес голоса из события. В контракте это DaoStaking.getVotingPower(voter) на момент голосования, то есть застейканная сумма. */
  weight: {
    type: mongoose.Schema.Types.Decimal128,
    required: true,
  },
  /** Причина голосования из события, может быть пустой. */
  reason: {
    type: String,
    default: '',
  },
  /** Идентификатор сети. */
  chainId: {
    type: String,
    required: true,
    trim: true,
  },
  /** Хеш транзакции с голосом. */
  transactionHash: {
    type: String,
    required: true,
    trim: true,
  },
  /** Порядковый номер лога внутри транзакции. */
  logIndex: {
    type: Number,
    required: true,
  },
  /** Номер блока с голосом. */
  blockNumber: {
    type: Number,
    required: true,
  },
  /** Время создания документа в базе, unix. */
  createdAt: {
    type: Number,
    default: () => Math.floor(Date.now() / 1000),
  },
  /** Время последнего обновления документа в базе, unix. */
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
