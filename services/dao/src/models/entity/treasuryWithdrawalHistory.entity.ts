import mongoose, { Schema, Types } from 'mongoose';
import type { InferRawDocType } from 'mongoose';

const treasuryWithdrawalHistorySchemaDefinition = {
  /** Кому вывели средства из трежари, из Treasury_Withdrawal.to. */
  to: {
    type: String,
    required: true,
    trim: true,
  },
  /** Адрес токена из события. Нулевой адрес означает вывод нативного ETH (Treasury.withdrawETH). */
  token: {
    type: String,
    required: true,
    trim: true,
  },
  /** Выведенная сумма из события, без изменений. */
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
  /** Хеш транзакции вывода. Вместе с logIndex ключ идемпотентности. */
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
  /** Номер блока вывода. */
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

const treasuryWithdrawalHistorySchema = new Schema(treasuryWithdrawalHistorySchemaDefinition, {
  timestamps: { currentTime: () => Math.floor(Date.now() / 1000) },
});

treasuryWithdrawalHistorySchema.index({ transactionHash: 1, logIndex: 1 }, { unique: true });
treasuryWithdrawalHistorySchema.index({ to: 1, createdAt: -1 });
treasuryWithdrawalHistorySchema.index({ chainId: 1, blockNumber: 1 });

export type ITreasuryWithdrawalHistoryEntity = InferRawDocType<typeof treasuryWithdrawalHistorySchemaDefinition> & {
  _id: Types.ObjectId;
};
export const TreasuryWithdrawalHistoryEntity = mongoose.model(
  'TreasuryWithdrawalHistory',
  treasuryWithdrawalHistorySchema,
);
