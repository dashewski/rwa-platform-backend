import type { FilterQuery, SortOrder } from 'mongoose';
import mongoose from 'mongoose';
import { ReferrerRewardEntity } from '../models/entity/referrerReward.entity';
import type { IReferrerRewardEntity } from '../models/entity/referrerReward.entity';
import { TraceDecorator } from '@shared/monitoring/src/traceDecorator';

export class ReferrerRewardRepository {
  constructor(private readonly model = ReferrerRewardEntity) {}

  @TraceDecorator()
  async create(
    data: Pick<
      IReferrerRewardEntity,
      | 'referrerWallet'
      | 'referrerId'
      | 'chainId'
      | 'tokenAddress'
      | 'referralWallet'
      | 'transactionHash'
      | 'logIndex'
      | 'blockNumber'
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

  @TraceDecorator()
  async countByReferrer(referrerWallet: string, chainId: string, tokenAddress: string) {
    return await this.model.countDocuments({ referrerWallet, chainId, tokenAddress }).lean();
  }
}
