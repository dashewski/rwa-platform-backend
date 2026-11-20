import mongoose, { Schema, Types } from 'mongoose';
import type { InferRawDocType } from 'mongoose';

const treasuryRewardsRoundSchemaDefinition = {
  /** Номер раунда из Treasury_RoundOpened.roundId. Счётчик контракта, начинается с 1. */
  roundId: {
    type: String,
    required: true,
    trim: true,
  },
  /** Адрес токена, которым раунд платит, из события. */
  token: {
    type: String,
    required: true,
    trim: true,
  },
  /** Сколько токенов раунд может выплатить всего, из Treasury_RoundOpened.totalTokenAmount. */
  totalTokenAmount: {
    type: mongoose.Schema.Types.Decimal128,
    required: true,
  },
  /** Сколько поинтов раунд принимает всего, из Treasury_RoundOpened.totalPointsAmount. Курс раунда: totalTokenAmount / totalPointsAmount. */
  totalPointsAmount: {
    type: mongoose.Schema.Types.Decimal128,
    required: true,
  },
  /** Сколько поинтов уже сожжено в этом раунде. 0 при открытии, дальше += burned из каждого Treasury_RoundClaimed. */
  burnedPointsAmount: {
    type: mongoose.Schema.Types.Decimal128,
    required: true,
    default: () => mongoose.Types.Decimal128.fromString('0'),
  },
  /** Время, после которого claim по этому раунду режется, unix, из Treasury_RoundOpened.deadline. */
  deadline: {
    type: Number,
    required: true,
  },
  /** Остановлен ли раунд досрочно. false при открытии, true по Treasury_RoundStopped; остановленный раунд больше не принимает claim. */
  isStoped: {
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
  /** Хеш транзакции открытия раунда. */
  transactionHash: {
    type: String,
    required: true,
    trim: true,
  },
  /** Порядковый номер лога открытия. */
  logIndex: {
    type: Number,
    required: true,
  },
  /** Номер блока открытия. */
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

const treasuryRewardsRoundSchema = new Schema(treasuryRewardsRoundSchemaDefinition, {
  timestamps: { currentTime: () => Math.floor(Date.now() / 1000) },
});

treasuryRewardsRoundSchema.index({ chainId: 1, roundId: 1 }, { unique: true });
treasuryRewardsRoundSchema.index({ token: 1 });
treasuryRewardsRoundSchema.index({ isStoped: 1 });
treasuryRewardsRoundSchema.index({ deadline: 1 });

export type ITreasuryRewardsRoundEntity = InferRawDocType<typeof treasuryRewardsRoundSchemaDefinition> & {
  _id: Types.ObjectId;
};
export const TreasuryRewardsRoundEntity = mongoose.model('TreasuryRewardsRound', treasuryRewardsRoundSchema);
