import type { FilterQuery, SortOrder } from 'mongoose';
import mongoose from 'mongoose';
import { StakingHistoryEntity } from '../models/entity/stakingHistory.entity';
import type { IStakingHistoryEntity } from '../models/entity/stakingHistory.entity';
import { TraceDecorator } from '@shared/monitoring/src/traceDecorator';

export class StakingHistoryRepository {
  constructor(private readonly model = StakingHistoryEntity) {}

  @TraceDecorator()
  async create(
    data: Pick<
      IStakingHistoryEntity,
      'staker' | 'type' | 'chainId' | 'transactionHash' | 'logIndex' | 'blockNumber'
    > & {
      amount: string;
      newVotingPower: string;
    },
  ) {
    const doc = await this.model.create({
      ...data,
      amount: mongoose.Types.Decimal128.fromString(data.amount),
      newVotingPower: mongoose.Types.Decimal128.fromString(data.newVotingPower),
    });
    return doc.toObject();
  }

  @TraceDecorator()
  async findByStaker(staker: string, chainId: string, limit: number = 100, offset: number = 0) {
    return await this.model
      .find({ chainId, staker })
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
