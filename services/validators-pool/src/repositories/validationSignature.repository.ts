import { TraceDecorator } from '@shared/monitoring/src/traceDecorator';
import { ValidationSignature } from '../models/entity/validationSignature.entity';
import type { IValidationSignature } from '../models/entity/validationSignature.entity';

export class ValidationSignatureRepository {
  constructor(private readonly model = ValidationSignature) {}

  @TraceDecorator()
  async create(data: Pick<IValidationSignature, 'taskId' | 'validator' | 'hash' | 'signature'>) {
    const doc = await this.model.create(data);

    return doc.toObject();
  }

  @TraceDecorator()
  async findByTaskId(taskId: string) {
    return this.model.find({ taskId }).sort({ createdAt: 'asc' }).lean();
  }

  @TraceDecorator()
  async countByTaskId(taskId: string): Promise<number> {
    return this.model.countDocuments({ taskId });
  }
}
