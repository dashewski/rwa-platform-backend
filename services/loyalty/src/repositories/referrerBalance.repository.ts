import type { FilterQuery, SortOrder } from 'mongoose';
import mongoose from 'mongoose';
import { ReferrerBalanceEntity } from '../models/entity/referrerBalance.entity';
import { TraceDecorator } from '@shared/monitoring/src/traceDecorator';

export class ReferrerBalanceRepository {
  constructor(private readonly model = ReferrerBalanceEntity) {}

  @TraceDecorator()
  async addRewardAmount(
    referrerWallet: string,
    referrerId: string,
    chainId: string,
    tokenAddress: string,
    amount: string,
  ) {
    const doc = await this.model
      .findOneAndUpdate(
        { referrerWallet, referrerId, chainId, tokenAddress },
        {
          $inc: {
            totalRewardAmount: mongoose.Types.Decimal128.fromString(amount),
          },
        },
        {
          new: true,
          upsert: true,
          setDefaultsOnInsert: true,
        },
      )
      .lean();

    return doc;
  }

  @TraceDecorator()
  async addWithdrawnAmount(
    referrerWallet: string,
    referrerId: string,
    chainId: string,
    tokenAddress: string,
    amount: string,
  ) {
    const doc = await this.model
      .findOneAndUpdate(
        { referrerWallet, referrerId, chainId, tokenAddress },
        {
          $inc: {
            totalWithdrawnAmount: mongoose.Types.Decimal128.fromString(amount),
          },
        },
        {
          new: true,
          upsert: true,
          setDefaultsOnInsert: true,
        },
      )
      .lean();

    return doc;
  }

  @TraceDecorator()
  async acquireWithdrawTask(
    referrerWallet: string,
    referrerId: string,
    chainId: string,
    tokenAddress: string,
    now: number,
    cooldown: number,
  ) {
    const doc = await this.model
      .findOneAndUpdate(
        {
          referrerWallet,
          referrerId,
          chainId,
          tokenAddress,
          $or: [{ taskCooldown: { $exists: false } }, { taskCooldown: { $lt: now } }],
        },
        { $set: { taskCooldown: cooldown } },
        { new: true },
      )
      .lean();

    return doc;
  }

  @TraceDecorator()
  async releaseWithdrawTask(referrerWallet: string, referrerId: string, chainId: string, tokenAddress: string) {
    await this.model.updateOne(
      { referrerWallet, referrerId, chainId, tokenAddress },
      { $unset: { taskCooldown: '' } },
    );
  }

  @TraceDecorator()
  async setWithdrawTask(
    referrerWallet: string,
    referrerId: string,
    chainId: string,
    tokenAddress: string,
    data: { taskId: string; taskAmount: string; taskExpiredAt: number; taskCooldown: number },
  ) {
    const doc = await this.model
      .findOneAndUpdate(
        { referrerWallet, referrerId, chainId, tokenAddress },
        { $set: data },
        { new: true, upsert: true, setDefaultsOnInsert: true },
      )
      .lean();

    return doc;
  }

  @TraceDecorator()
  async findByReferrerAndToken(
    referrerWallet: string,
    referrerId: string,
    chainId: string,
    tokenAddress: string,
  ) {
    return await this.model
      .findOne({ referrerWallet, referrerId, chainId, tokenAddress })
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
