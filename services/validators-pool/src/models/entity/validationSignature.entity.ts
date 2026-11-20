import mongoose, { Schema } from 'mongoose';
import type { InferRawDocType, Types } from 'mongoose';

const validationSignatureSchemaDefinition = {
  taskId: {
    type: String,
    required: true,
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

const validationSignatureSchema = new Schema(validationSignatureSchemaDefinition, {
  timestamps: { currentTime: () => Math.floor(Date.now() / 1000) },
});

validationSignatureSchema.index({ taskId: 1 });
validationSignatureSchema.index({ taskId: 1, validator: 1 }, { unique: true });
validationSignatureSchema.index({ createdAt: -1 });

export type IValidationSignature = InferRawDocType<typeof validationSignatureSchemaDefinition> & {
  _id: Types.ObjectId;
};

export const ValidationSignature = mongoose.model('ValidationSignature', validationSignatureSchema);
