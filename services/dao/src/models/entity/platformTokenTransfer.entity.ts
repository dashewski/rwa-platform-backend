import mongoose, { Schema, Types } from 'mongoose';
import type { InferRawDocType } from 'mongoose';

const platformTokenTransferSchemaDefinition = {
  /** Отправитель из PlatformToken_Transfer.from. Нулевой адрес при минте. При стейке это кошелёк юзера, при выводе - адрес DaoStaking. */
  from: {
    type: String,
    required: true,
    trim: true,
  },
  /** Получатель из PlatformToken_Transfer.to. Нулевой адрес при сжигании. При стейке это адрес DaoStaking, при выводе - кошелёк юзера. */
  to: {
    type: String,
    required: true,
    trim: true,
  },
  /** Адрес контракта PlatformToken, который выпустил событие. В самом событии его нет: берётся из AddressBook.platformToken(). */
  tokenAddress: {
    type: String,
    required: true,
    trim: true,
  },
  /** Переведённая сумма из PlatformToken_Transfer.amount, без изменений. */
  amount: {
    type: mongoose.Schema.Types.Decimal128,
    required: true,
  },
  /** Идентификатор сети. */
  chainId: {
    type: String,
    required: true,
    trim: true,
  },
  /** Хеш транзакции, в которой прошёл перевод. Вместе с logIndex ключ идемпотентности. */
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
  /** Номер блока, в котором лежит событие. */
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

const platformTokenTransferSchema = new Schema(platformTokenTransferSchemaDefinition, {
  timestamps: { currentTime: () => Math.floor(Date.now() / 1000) },
});

platformTokenTransferSchema.index({ from: 1, createdAt: -1 });
platformTokenTransferSchema.index({ to: 1, createdAt: -1 });
platformTokenTransferSchema.index({ transactionHash: 1, logIndex: 1 }, { unique: true });
platformTokenTransferSchema.index({ tokenAddress: 1, chainId: 1 });
platformTokenTransferSchema.index({ chainId: 1, blockNumber: 1 });

export type IPlatformTokenTransferEntity = InferRawDocType<typeof platformTokenTransferSchemaDefinition> & {
  _id: Types.ObjectId;
};
export const PlatformTokenTransferEntity = mongoose.model('PlatformTokenTransfer', platformTokenTransferSchema);
