import type { FilterQuery, SortOrder } from 'mongoose';
import mongoose from 'mongoose';
import { AppError } from '@shared/errors/app-errors';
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
  async reserveApprovalSignatures(
    referrerWallet: string,
    referrerId: string,
    chainId: string,
    tokenAddress: string,
    data: { taskId: string; expired: number; taskAmount: string },
  ) {
    const now = Math.floor(Date.now() / 1000);
    const graceSeconds = 300;

    const doc = await this.model
      .findOneAndUpdate(
        {
          referrerWallet,
          referrerId,
          chainId,
          tokenAddress,
          approvalSignaturesTaskAvailableAt: { $lte: now },
        },
        {
          $set: {
            approvalSignaturesTaskId: data.taskId,
            approvalSignaturesTaskExpired: data.expired,
            approvalSignaturesTaskAvailableAt: data.expired + graceSeconds,
            taskAmount: data.taskAmount,
          },
        },
        { new: true },
      )
      .lean();

    if (!doc) {
      throw new AppError({
        message: `Referrer balance ${referrerWallet} ${chainId} ${tokenAddress} already has an active approval signatures task`,
        statusCode: 409,
        code: 'APPROVAL_ALREADY_PENDING',
      });
    }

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
