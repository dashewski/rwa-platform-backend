import type { FilterQuery, SortOrder } from 'mongoose';
import mongoose from 'mongoose';
import { TreasuryRewardsRoundEntity } from '../models/entity/treasuryRewardsRound.entity';
import type { ITreasuryRewardsRoundEntity } from '../models/entity/treasuryRewardsRound.entity';
import { TraceDecorator } from '@shared/monitoring/src/traceDecorator';

export class TreasuryRewardsRoundRepository {
  constructor(private readonly model = TreasuryRewardsRoundEntity) {}

  @TraceDecorator()
  async create(
    data: Pick<
      ITreasuryRewardsRoundEntity,
      'roundId' | 'token' | 'deadline' | 'chainId' | 'transactionHash' | 'logIndex' | 'blockNumber'
    > & {
      totalTokenAmount: string;
      totalPointsAmount: string;
    },
  ) {
    const doc = await this.model.create({
      ...data,
      totalTokenAmount: mongoose.Types.Decimal128.fromString(data.totalTokenAmount),
      totalPointsAmount: mongoose.Types.Decimal128.fromString(data.totalPointsAmount),
    });
    return doc.toObject();
  }

  @TraceDecorator()
  async incrementBurnedPoints(chainId: string, roundId: string, burned: string) {
    const doc = await this.model
      .findOneAndUpdate(
        { chainId, roundId },
        {
          $inc: { burnedPointsAmount: mongoose.Types.Decimal128.fromString(burned) },
        },
        { new: true },
      )
      .lean();

    return doc;
  }

  @TraceDecorator()
  async setStoped(chainId: string, roundId: string) {
    const doc = await this.model
      .findOneAndUpdate(
        { chainId, roundId },
        { $set: { isStoped: true } },
        { new: true },
      )
      .lean();

    return doc;
  }

  @TraceDecorator()
  async findOne(chainId: string, roundId: string) {
    return await this.model.findOne({ chainId, roundId }).lean();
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
