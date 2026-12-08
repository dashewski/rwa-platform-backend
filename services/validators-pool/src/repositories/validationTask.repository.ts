import { TraceDecorator } from '@shared/monitoring/src/traceDecorator';
import { ValidationTask } from '../models/entity/validationTask.entity';
import type { IValidationTask } from '../models/entity/validationTask.entity';

export class ValidationTaskRepository {
  constructor(private readonly model = ValidationTask) {}

  @TraceDecorator()
  async upsert(
    data: Pick<
      IValidationTask,
      'method' | 'target' | 'ownerId' | 'ownerType' | 'requiredSignatures' | 'expired'
    > & { _id: string },
  ) {
    const doc = await this.model
      .findOneAndUpdate(
        { _id: data._id },
        {
          $setOnInsert: {
            _id: data._id,
            method: data.method,
            target: data.target,
            ownerId: data.ownerId,
            ownerType: data.ownerType,
            requiredSignatures: data.requiredSignatures,
            expired: data.expired,
          },
        },
        { new: true, upsert: true },
      )
      .lean();

    return doc;
  }

  @TraceDecorator()
  async findById(id: string) {
    const doc = await this.model.findById(id).lean();

    return doc;
  }
}
