import mongoose from 'mongoose';
import { UserFeesEntity } from '../models/entity/userFees.entity';
import type { IUserFeesEntity } from '../models/entity/userFees.entity';
import { TraceDecorator } from '@shared/monitoring/src/traceDecorator';

export class UserFeesRepository {
  constructor(private readonly model = UserFeesEntity) {}

  @TraceDecorator()
  async addProtocolFees(userWallet: string, chainId: string, feesTokenAddress: string, amount: string) {
    const doc = await this.model
      .findOneAndUpdate(
        { userWallet, chainId, feesTokenAddress },
        { $inc: { totalProtocolFees: mongoose.Types.Decimal128.fromString(amount) } },
        { new: true, upsert: true, setDefaultsOnInsert: true },
      )
      .lean();

    return doc;
  }

  @TraceDecorator()
  async findByWalletAndToken(userWallet: string, chainId: string, feesTokenAddress: string) {
    const doc = await this.model.findOne({ userWallet, chainId, feesTokenAddress }).lean();

    return doc;
  }

  @TraceDecorator()
  async findAll(
    filter: Record<string, any> = {},
    sort: Record<string, 1 | -1> = { createdAt: -1 },
    limit: number = 100,
    offset: number = 0,
  ) {
    return await this.model.find(filter).sort(sort).skip(offset).limit(limit).lean();
  }
}

export type { IUserFeesEntity };
