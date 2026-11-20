import { TraceDecorator } from '@shared/monitoring/src/traceDecorator';
import { ValidationRecord } from '../models/entity/validationRecord.entity';
import type { IValidationRecord } from '../models/entity/validationRecord.entity';

export class ValidationRecordRepository {
  constructor(private readonly model = ValidationRecord) {}

  @TraceDecorator()
  async create(
    data: Pick<IValidationRecord, 'taskId' | 'method' | 'target' | 'validator' | 'hash' | 'signature'>,
  ) {
    const doc = await this.model.create(data);

    return doc.toObject();
  }
}
