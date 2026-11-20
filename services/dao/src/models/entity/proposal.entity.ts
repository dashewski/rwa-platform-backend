import mongoose, { Schema, Types } from 'mongoose';
import type { InferRawDocType } from 'mongoose';

const proposalSchemaDefinition = {
  /** Номер предложения из Governance_ProposalCreated.proposalId. Счётчик контракта, начинается с 1. */
  proposalId: {
    type: String,
    required: true,
    trim: true,
  },
  /** Кто создал предложение, из события. */
  proposer: {
    type: String,
    required: true,
    trim: true,
  },
  /** Адрес контракта, который будет вызван при исполнении, из события. */
  target: {
    type: String,
    required: true,
    trim: true,
  },
  /** Calldata для вызова target, из события. Governance исполняет её как target.call(data). */
  data: {
    type: String,
    required: true,
  },
  /** Текст предложения, из события. */
  description: {
    type: String,
    required: true,
  },
  /** Время создания предложения, unix, из события. */
  creationTime: {
    type: Number,
    required: true,
  },
  /** Время окончания голосования, unix. В контракте это creationTime + config.votingPeriod() на момент создания. */
  endTime: {
    type: Number,
    required: true,
  },
  /** Исполнено ли. false при создании (так в событии), true по Governance_ProposalExecuted. */
  executed: {
    type: Boolean,
    required: true,
    default: false,
  },
  /** Отменено ли. false при создании, true по Governance_ProposalCancelled. */
  cancelled: {
    type: Boolean,
    required: true,
    default: false,
  },
  /** Идентификатор сети. */
  chainId: {
    type: String,
    required: true,
    trim: true,
  },
  /** Хеш транзакции, в которой предложение создали. */
  transactionHash: {
    type: String,
    required: true,
    trim: true,
  },
  /** Порядковый номер лога внутри транзакции создания. */
  logIndex: {
    type: Number,
    required: true,
  },
  /** Номер блока создания. */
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
