import mongoose, { Schema, Types } from 'mongoose';
import type { InferRawDocType } from 'mongoose';

const daoUserSchemaDefinition = {
  /** Адрес кошелька. Вместе с chainId ключ документа; появляется из from/to в PlatformToken_Transfer и из staker/user в событиях стейкинга. */
  user: {
    type: String,
    required: true,
    trim: true,
  },
  /** Свободный баланс PlatformToken на кошельке. Копится из PlatformToken_Transfer: += amount при to === user, -= amount при from === user. Индексация идёт с блока деплоя токена, поэтому стартовый снапшот не нужен. */
  platformTokenBalance: {
    type: mongoose.Schema.Types.Decimal128,
    required: true,
    default: () => mongoose.Types.Decimal128.fromString('0'),
  },
  /** Сколько PlatformToken застейкано в DaoStaking. Не сумма дельт: перезаписывается абсолютным newVotingPower из DaoStaking_TokensStaked / DaoStaking_TokensUnstaked (это ровно stakedAmount[user] в контракте). */
  platformTokenStakedAmount: {
    type: mongoose.Schema.Types.Decimal128,
    required: true,
    default: () => mongoose.Types.Decimal128.fromString('0'),
  },
  /** До какого момента стейк заблокирован голосованием, unix. Берётся из DaoStaking_TokensLocked.unlockTimestamp; контракт эмитит событие только когда лок растёт, поэтому значение только увеличивается. */
  stakingLockTimestamp: {
    type: Number,
    required: true,
    default: 0,
  },
  /** С какого момента начисляется текущий открытый период поинтов, unix. Это nowStakeTime[user] в DaoStaking; приходит из конверта события stake/unstake, которое контракт эмитит уже после записи block.timestamp. */
  nowStakeTime: {
    type: Number,
    required: true,
    default: 0,
  },
  /**
   * Поинты, закрытые в прошлых периодах, в wei. Приходит абсолютным значением
   * из DaoStaking_TokensStaked / DaoStaking_TokensUnstaked.newAccruedPoints,
   * то есть ровно accruedPoints[user] в DaoStaking после закрытия периода.
   */
  accruedPoints: {
    type: mongoose.Schema.Types.Decimal128,
    required: true,
    default: () => mongoose.Types.Decimal128.fromString('0'),
  },
  /** Поинты, уже сожжённые в раундах наград, в wei. Копится из Treasury_RoundClaimed.burned; контрактный burnedPoints[user] не эмитится целиком, поэтому сумма ведётся здесь. */
  burnedPoints: {
    type: mongoose.Schema.Types.Decimal128,
    required: true,
    default: () => mongoose.Types.Decimal128.fromString('0'),
  },
  /** Идентификатор сети, в которой живёт кошелёк. */
  chainId: {
    type: String,
    required: true,
    trim: true,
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

const daoUserSchema = new Schema(daoUserSchemaDefinition, {
  timestamps: { currentTime: () => Math.floor(Date.now() / 1000) },
});

daoUserSchema.index({ chainId: 1, user: 1 }, { unique: true });
daoUserSchema.index({ user: 1 });

export type IDaoUserEntity = InferRawDocType<typeof daoUserSchemaDefinition> & {
  _id: Types.ObjectId;
};
export const DaoUserEntity = mongoose.model('DaoUser', daoUserSchema);
