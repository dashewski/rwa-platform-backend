import mongoose, { Schema, Types } from 'mongoose';
import type { InferRawDocType } from 'mongoose';
import { StakingHistoryTypeList } from '../shared/enums.model';

const stakingHistorySchemaDefinition = {
  /** Кто стейкал или выводил, из DaoStaking_TokensStaked / TokensUnstaked.staker. */
  staker: {
    type: String,
    required: true,
    trim: true,
  },
  /** Тип операции: stake из DaoStaking_TokensStaked, unstake из DaoStaking_TokensUnstaked. */
  type: {
    type: String,
    required: true,
    enum: StakingHistoryTypeList,
  },
  /** Дельта операции из события: сколько зашло в стейк или вышло из него именно в этот раз. */
  amount: {
    type: mongoose.Schema.Types.Decimal128,
    required: true,
  },
  /** Абсолютный размер стейка после операции из события, то есть stakedAmount[user] в контракте после мутации. */
  newVotingPower: {
    type: mongoose.Schema.Types.Decimal128,
    required: true,
  },
  /** Идентификатор сети. */
  chainId: {
    type: String,
    required: true,
    trim: true,
  },
  /** Хеш транзакции операции. */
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
  /** Номер блока операции. */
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

const stakingHistorySchema = new Schema(stakingHistorySchemaDefinition, {
  timestamps: { currentTime: () => Math.floor(Date.now() / 1000) },
});

stakingHistorySchema.index({ staker: 1, createdAt: -1 });
stakingHistorySchema.index({ transactionHash: 1, logIndex: 1 }, { unique: true });
stakingHistorySchema.index({ chainId: 1, staker: 1 });
stakingHistorySchema.index({ chainId: 1, blockNumber: 1 });

export type IStakingHistoryEntity = InferRawDocType<typeof stakingHistorySchemaDefinition> & {
  _id: Types.ObjectId;
};
export const StakingHistoryEntity = mongoose.model('StakingHistory', stakingHistorySchema);
