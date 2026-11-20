import { AppError } from '@shared/errors/app-errors';
import { TraceDecorator } from '@shared/monitoring/src/traceDecorator';
import { ValidationTask } from '../models/entity/validationTask.entity';
import type { IValidationTask } from '../models/entity/validationTask.entity';

export class ValidationTaskRepository {
  constructor(private readonly model = ValidationTask) {}

  @TraceDecorator()
  async create(
    data: Pick<
      IValidationTask,
      'method' | 'target' | 'ownerId' | 'ownerType' | 'requiredSignatures' | 'expired'
    >,
  ) {
    const doc = await this.model.create(data);

    return doc.toObject();
  }

  @TraceDecorator()
  async findById(id: string) {
    const doc = await this.model.findById(id).lean();

    if (!doc) {
      throw new AppError({
        message: `ValidationTask ${id} not found`,
        statusCode: 404,
        code: 'NOT_FOUND',
      });
    }

    return doc;
  }

  @TraceDecorator()
  async findActive(method: string, target: string) {
    const now = Math.floor(Date.now() / 1000);

    return this.model
      .findOne({
        method,
        target,
        expired: { $gt: now },
      })
      .lean();
  }
}
