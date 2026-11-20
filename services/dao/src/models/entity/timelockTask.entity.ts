import mongoose, { Schema, Types } from 'mongoose';
import type { InferRawDocType } from 'mongoose';

const timelockTaskSchemaDefinition = {
  /** Адрес контракта, который будет вызван при исполнении задачи, из Timelock_TransactionQueued.target. */
  target: {
    type: String,
    required: true,
    trim: true,
  },
  /** Calldata для вызова target, из события. Таймлок исполняет её как target.call(data). */
  data: {
    type: String,
    required: true,
  },
  /** Время, с которого задачу разрешено исполнить, unix. В контракте требует eta >= момент постановки + config.timelockDelay(). */
  eta: {
    type: Number,
    required: true,
  },
  /** Исполнена ли задача. false при постановке, true по Timelock_TransactionExecuted. */
  executed: {
    type: Boolean,
    required: true,
    default: false,
  },
  /** Отменена ли задача. false при постановке, true по Timelock_TransactionCancelled. */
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
  /** Хеш транзакции постановки в очередь, из Timelock_TransactionQueued. */
  creationTx: {
    type: String,
    required: true,
    trim: true,
  },
  /** Номер блока постановки в очередь. */
  creationBlockNumber: {
    type: Number,
    required: true,
  },
  /** Порядковый номер лога постановки; вместе с creationTx ключ идемпотентности. */
  creationLogIndex: {
    type: Number,
    required: true,
  },
  /** Хеш транзакции исполнения, заполняется только из Timelock_TransactionExecuted. */
  executeTx: {
    type: String,
    trim: true,
  },
  /** Номер блока исполнения. */
  executeBlockNumber: {
    type: Number,
  },
  /** Порядковый номер лога исполнения. */
  executeLogIndex: {
    type: Number,
  },
  /** Хеш транзакции отмены, заполняется только из Timelock_TransactionCancelled. Это отдельная транзакция, не та, что в executeTx. */
  cancelledTx: {
    type: String,
    trim: true,
  },
  /** Номер блока отмены. */
  cancelledBlockNumber: {
    type: Number,
  },
  /** Порядковый номер лога отмены. */
  cancelledLogIndex: {
    type: Number,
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

const timelockTaskSchema = new Schema(timelockTaskSchemaDefinition, {
  timestamps: { currentTime: () => Math.floor(Date.now() / 1000) },
});

timelockTaskSchema.index({ chainId: 1, creationTx: 1, creationLogIndex: 1 }, { unique: true });
timelockTaskSchema.index({ chainId: 1, target: 1, eta: 1 });
timelockTaskSchema.index({ executed: 1 });
timelockTaskSchema.index({ cancelled: 1 });
timelockTaskSchema.index({ eta: 1 });
timelockTaskSchema.index({ createdAt: -1 });

export type ITimelockTaskEntity = InferRawDocType<typeof timelockTaskSchemaDefinition> & {
  _id: Types.ObjectId;
};
export const TimelockTaskEntity = mongoose.model('TimelockTask', timelockTaskSchema);
