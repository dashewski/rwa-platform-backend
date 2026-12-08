import { AppError } from '@shared/errors/app-errors';
import type { FilterQuery, SortOrder } from 'mongoose';
import { BusinessEntity } from '../models/entity/business.entity';
import type { IBusinessEntity } from '../models/entity/business.entity';
import { TraceDecorator } from '@shared/monitoring/src/traceDecorator';

export class BusinessRepository {
  constructor(private readonly model = BusinessEntity) {}

  @TraceDecorator()
  async createBusiness(
    data: Pick<IBusinessEntity, 'ownerId' | 'ownerType' | 'name' | 'chainId'> &
      Partial<
        Pick<IBusinessEntity, 'description' | 'tags' | 'image' | 'fileId' | 'country' | 'businessType' | 'socials'>
      >,
  ) {
    const doc = await this.model.create(data);
    return doc.toObject();
  }

  @TraceDecorator()
  async reserveApprovalSignatures(
    id: string,
    data: {
      taskId: string;
      expired: number;
      createRWAFee: string;
      deployFeeToken: string;
      deployerWallet: string;
      ownerWallet: string;
    },
  ) {
    const now = Math.floor(Date.now() / 1000);
    const graceSeconds = 300;

    const doc = await this.model
      .findOneAndUpdate(
        {
          _id: id,
          tokenAddress: { $exists: false },
          approvalSignaturesTaskAvailableAt: { $lte: now },
        },
        {
          $set: {
            approvalSignaturesTaskId: data.taskId,
            approvalSignaturesTaskExpired: data.expired,
            approvalSignaturesTaskAvailableAt: data.expired + graceSeconds,
            createRWAFee: data.createRWAFee,
            deployFeeToken: data.deployFeeToken,
            deployerWallet: data.deployerWallet,
            ownerWallet: data.ownerWallet,
          },
        },
        { new: true },
      )
      .lean();

    if (!doc) {
      throw new AppError({
        message: `Business ${id} already has an active approval signatures task`,
        statusCode: 409,
        code: 'APPROVAL_ALREADY_PENDING',
      });
    }

    return doc;
  }

  @TraceDecorator()
  async updateBusiness(
    id: string,
    data: Partial<
      Pick<
        IBusinessEntity,
        | 'chainId'
        | 'ownerWallet'
        | 'name'
        | 'tokenAddress'
        | 'description'
        | 'tags'
        | 'image'
        | 'fileId'
        | 'riskScore'
        | 'approvalSignaturesTaskId'
        | 'approvalSignaturesTaskExpired'
        | 'createRWAFee'
        | 'deployFeeToken'
        | 'deployerWallet'


        | 'country'
        | 'businessType'
        | 'socials'
        | 'paused'
      >
    >,
  ) {
    const doc = await this.model.findByIdAndUpdate(id, data, { new: true }).lean();

    if (!doc) {
      throw new AppError({
        message: `Business ${id} not found`,
        statusCode: 404,
        code: 'NOT_FOUND',
      });
    }

    return doc;
  }

  @TraceDecorator()
  async updateBusinessByTokenAddress(tokenAddress: string, data: Partial<Pick<IBusinessEntity, 'paused'>>) {
    const doc = await this.model.findOneAndUpdate({ tokenAddress }, data, { new: true }).lean();

    if (!doc) {
      throw new AppError({
        message: `Business with token address ${tokenAddress} not found`,
        statusCode: 404,
        code: 'NOT_FOUND',
      });
    }

    return doc;
  }

  @TraceDecorator()
  async findById(id: string) {
    const doc = await this.model.findById(id).lean();

    if (!doc) {
      throw new AppError({
        message: `Business ${id} not found`,
        statusCode: 404,
        code: 'NOT_FOUND',
      });
    }

    return doc;
  }

  @TraceDecorator()
  async findAll(
    filter: FilterQuery<typeof this.model> = {},
    sort: { [key: string]: SortOrder } = { createdAt: 'asc' },
    limit: number = 100,
    offset: number = 0,
  ) {
    return await this.model.find(filter).sort(sort).skip(offset).limit(limit).lean();
  }
}
