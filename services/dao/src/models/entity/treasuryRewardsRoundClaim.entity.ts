import mongoose, { Schema, Types } from 'mongoose';
import type { InferRawDocType } from 'mongoose';

const treasuryRewardsRoundClaimSchemaDefinition = {
  /** Номер раунда, из которого забрали выплату, из Treasury_RoundClaimed.roundId. */
  roundId: {
    type: String,
    required: true,
    trim: true,
  },
  /** Кто забрал выплату, из события. */
  user: {
    type: String,
    required: true,
    trim: true,
  },
  /** Адрес токена выплаты, из события. */
  token: {
    type: String,
    required: true,
    trim: true,
  },
  /** Сколько поинтов сожгли в этой выплате, из события. */
  burned: {
    type: mongoose.Schema.Types.Decimal128,
    required: true,
  },
  /** Сколько токенов получил юзер, из события. В контракте это burned * totalTokenAmount / totalPointsAmount. */
  paid: {
    type: mongoose.Schema.Types.Decimal128,
    required: true,
  },
  /** Идентификатор сети. */
  chainId: {
    type: String,
    required: true,
    trim: true,
  },
  /** Хеш транзакции выплаты. Вместе с logIndex ключ идемпотентности. */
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
  /** Номер блока выплаты. */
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

const treasuryRewardsRoundClaimSchema = new Schema(treasuryRewardsRoundClaimSchemaDefinition, {
  timestamps: { currentTime: () => Math.floor(Date.now() / 1000) },
});

treasuryRewardsRoundClaimSchema.index({ transactionHash: 1, logIndex: 1 }, { unique: true });
treasuryRewardsRoundClaimSchema.index({ chainId: 1, roundId: 1 });
treasuryRewardsRoundClaimSchema.index({ user: 1, createdAt: -1 });

export type ITreasuryRewardsRoundClaimEntity = InferRawDocType<typeof treasuryRewardsRoundClaimSchemaDefinition> & {
  _id: Types.ObjectId;
};
export const TreasuryRewardsRoundClaimEntity = mongoose.model(
  'TreasuryRewardsRoundClaim',
  treasuryRewardsRoundClaimSchema,
);
