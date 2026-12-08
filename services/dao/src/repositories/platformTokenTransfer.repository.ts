import type { FilterQuery, SortOrder } from 'mongoose';
import mongoose from 'mongoose';
import { PlatformTokenTransferEntity } from '../models/entity/platformTokenTransfer.entity';
import type { IPlatformTokenTransferEntity } from '../models/entity/platformTokenTransfer.entity';
import { TraceDecorator } from '@shared/monitoring/src/traceDecorator';

export class PlatformTokenTransferRepository {
  constructor(private readonly model = PlatformTokenTransferEntity) {}

  @TraceDecorator()
  async create(
    data: Pick<
      IPlatformTokenTransferEntity,
      'from' | 'to' | 'tokenAddress' | 'chainId' | 'transactionHash' | 'logIndex' | 'blockNumber'
    > & {
      amount: string;
    },
  ) {
    const doc = await this.model.create({
      ...data,
      amount: mongoose.Types.Decimal128.fromString(data.amount),
    });
    return doc.toObject();
  }

  @TraceDecorator()
  async findByUser(user: string, chainId: string, limit: number = 100, offset: number = 0) {
    return await this.model
      .find({ chainId, $or: [{ from: user }, { to: user }] })
      .sort({ createdAt: -1 })
      .skip(offset)
      .limit(limit)
      .lean();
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
