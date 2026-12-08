import type { FilterQuery, SortOrder } from 'mongoose';
import mongoose from 'mongoose';
import { TreasuryRewardsRoundClaimEntity } from '../models/entity/treasuryRewardsRoundClaim.entity';
import type { ITreasuryRewardsRoundClaimEntity } from '../models/entity/treasuryRewardsRoundClaim.entity';
import { TraceDecorator } from '@shared/monitoring/src/traceDecorator';

export class TreasuryRewardsRoundClaimRepository {
  constructor(private readonly model = TreasuryRewardsRoundClaimEntity) {}

  @TraceDecorator()
  async create(
    data: Pick<
      ITreasuryRewardsRoundClaimEntity,
      'roundId' | 'user' | 'token' | 'chainId' | 'transactionHash' | 'logIndex' | 'blockNumber'
    > & {
      burned: string;
      paid: string;
    },
  ) {
    const doc = await this.model.create({
      ...data,
      burned: mongoose.Types.Decimal128.fromString(data.burned),
      paid: mongoose.Types.Decimal128.fromString(data.paid),
    });
    return doc.toObject();
  }

  @TraceDecorator()
  async findByRound(chainId: string, roundId: string, limit: number = 100, offset: number = 0) {
    return await this.model
      .find({ chainId, roundId })
      .sort({ createdAt: -1 })
      .skip(offset)
      .limit(limit)
      .lean();
  }

  @TraceDecorator()
  async findByUser(user: string, chainId: string, limit: number = 100, offset: number = 0) {
    return await this.model
      .find({ chainId, user })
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
