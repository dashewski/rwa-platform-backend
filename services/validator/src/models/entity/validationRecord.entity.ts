import mongoose, { Schema } from 'mongoose';
import type { InferRawDocType, Types } from 'mongoose';

const validationRecordSchemaDefinition = {
  taskId: {
    type: String,
    required: true,
  },
  method: {
    type: String,
    required: true,
    trim: true,
  },
  target: {
    type: String,
    required: true,
    trim: true,
  },
  validator: {
    type: String,
    required: true,
    trim: true,
  },
  hash: {
    type: String,
    required: true,
    trim: true,
  },
  signature: {
    type: String,
    required: true,
    trim: true,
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

const validationRecordSchema = new Schema(validationRecordSchemaDefinition, {
  timestamps: { currentTime: () => Math.floor(Date.now() / 1000) },
});

validationRecordSchema.index({ taskId: 1, validator: 1 }, { unique: true });
validationRecordSchema.index({ createdAt: -1 });

export type IValidationRecord = InferRawDocType<typeof validationRecordSchemaDefinition> & {
  _id: Types.ObjectId;
};

export const ValidationRecord = mongoose.model('ValidationRecord', validationRecordSchema);
