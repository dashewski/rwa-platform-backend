import mongoose, { Schema } from 'mongoose';
import type { InferRawDocType, Types } from 'mongoose';

const validationTaskSchemaDefinition = {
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
  ownerId: {
    type: String,
    required: true,
    trim: true,
  },
  ownerType: {
    type: String,
    required: true,
    trim: true,
  },
  requiredSignatures: {
    type: Number,
    required: true,
    min: 1,
  },
  expired: {
    type: Number,
    required: true,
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

const validationTaskSchema = new Schema(validationTaskSchemaDefinition, {
  timestamps: { currentTime: () => Math.floor(Date.now() / 1000) },
});

validationTaskSchema.index({ method: 1, target: 1, expired: 1 }, { unique: true });
validationTaskSchema.index({ ownerId: 1 });
validationTaskSchema.index({ createdAt: -1 });

export type IValidationTask = InferRawDocType<typeof validationTaskSchemaDefinition> & {
  _id: Types.ObjectId;
};

export const ValidationTask = mongoose.model('ValidationTask', validationTaskSchema);
