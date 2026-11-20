import type { FilterQuery, SortOrder } from 'mongoose';
import mongoose from 'mongoose';
import { ReferrerWithdrawalEntity } from '../models/entity/referrerWithdrawal.entity';
import type { IReferrerWithdrawalEntity } from '../models/entity/referrerWithdrawal.entity';
import { TraceDecorator } from '@shared/monitoring/src/traceDecorator';

export class ReferrerWithdrawalRepository {
  constructor(private readonly model = ReferrerWithdrawalEntity) {}

  @TraceDecorator()
  async create(
    data: Pick<
      IReferrerWithdrawalEntity,
      'referrerWallet' | 'referrerId' | 'chainId' | 'tokenAddress' | 'transactionHash' | 'logIndex' | 'blockNumber'
    > & { amount: string },
  ) {
    const doc = await this.model.create({
      ...data,
      amount: mongoose.Types.Decimal128.fromString(data.amount),
    });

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
