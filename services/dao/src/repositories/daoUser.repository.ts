import type { FilterQuery, SortOrder } from 'mongoose';
import mongoose from 'mongoose';
import { DaoUserEntity } from '../models/entity/daoUser.entity';
import type { IDaoUserEntity } from '../models/entity/daoUser.entity';
import { TraceDecorator } from '@shared/monitoring/src/traceDecorator';

export class DaoUserRepository {
  constructor(private readonly model = DaoUserEntity) {}

  @TraceDecorator()
  async create(data: Pick<IDaoUserEntity, 'user' | 'chainId'>) {
    const doc = await this.model.create(data);
    return doc.toObject();
  }

  @TraceDecorator()
  async incrementBalance(user: string, chainId: string, delta: string) {
    const doc = await this.model
      .findOneAndUpdate(
        { user, chainId },
        {
          $inc: { platformTokenBalance: mongoose.Types.Decimal128.fromString(delta) },
        },
        { new: true, upsert: true, setDefaultsOnInsert: true },
      )
      .lean();

    return doc;
  }

  @TraceDecorator()
  async setStakedAmount(user: string, chainId: string, amount: string) {
    const doc = await this.model
      .findOneAndUpdate(
        { user, chainId },
        {
          $set: { platformTokenStakedAmount: mongoose.Types.Decimal128.fromString(amount) },
        },
        { new: true, upsert: true, setDefaultsOnInsert: true },
      )
      .lean();

    return doc;
  }

  @TraceDecorator()
  async setPointsState(user: string, chainId: string, accruedPoints: string, nowStakeTime: number) {
    const doc = await this.model
      .findOneAndUpdate(
        { user, chainId },
        {
          $set: {
            accruedPoints: mongoose.Types.Decimal128.fromString(accruedPoints),
            nowStakeTime,
          },
        },
        { new: true, upsert: true, setDefaultsOnInsert: true },
      )
      .lean();

    return doc;
  }

  @TraceDecorator()
  async addBurnedPoints(user: string, chainId: string, burned: string) {
    const doc = await this.model
      .findOneAndUpdate(
        { user, chainId },
        { $inc: { burnedPoints: mongoose.Types.Decimal128.fromString(burned) } },
        { new: true, upsert: true, setDefaultsOnInsert: true },
      )
      .lean();

    return doc;
  }

  @TraceDecorator()
  async setStakingLockTimestamp(user: string, chainId: string, timestamp: number) {
    const doc = await this.model
      .findOneAndUpdate(
        { user, chainId },
        { $set: { stakingLockTimestamp: timestamp } },
        { new: true, upsert: true, setDefaultsOnInsert: true },
      )
      .lean();

    return doc;
  }

  @TraceDecorator()
  async findOne(user: string, chainId: string) {
    return await this.model.findOne({ user, chainId }).lean();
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
