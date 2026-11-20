import type { FilterQuery, SortOrder } from 'mongoose';
import { ProtocolFeesEntity } from '../models/entity/protocolFees.entity';
import type { IProtocolFeesEntity } from '../models/entity/protocolFees.entity';
import { TraceDecorator } from '@shared/monitoring/src/traceDecorator';

export class ProtocolFeesRepository {
  constructor(private readonly model = ProtocolFeesEntity) {}

  @TraceDecorator()
  async create(
    data: Pick<
      IProtocolFeesEntity,
      | 'eventType'
      | 'chainId'
      | 'userWallet'
      | 'feeToken'
      | 'poolAddress'
      | 'rwaAddress'
      | 'amount'
      | 'transactionHash'
      | 'logIndex'
      | 'blockNumber'
    >,
  ) {
    const doc = await this.model.create(data);
    return doc.toObject();
  }

  @TraceDecorator()
  async findAll(
    filter: FilterQuery<typeof this.model> = {},
    sort: { [key: string]: SortOrder } = { createdAt: 'desc' },
    limit: number = 100,
    offset: number = 0,
  ) {
    return await this.model.find(filter).sort(sort).skip(offset).limit(limit).lean();
  }
}
