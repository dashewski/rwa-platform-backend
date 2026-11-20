import type { FilterQuery, SortOrder } from 'mongoose';
import mongoose from 'mongoose';
import { TreasuryRewardsRoundClaimEntity } from '../models/entity/treasuryRewardsRoundClaim.entity';
import type { ITreasuryRewardsRoundClaimEntity } from '../models/entity/treasuryRewardsRoundClaim.entity';
import { TraceDecorator } from '@shared/monitoring/src/traceDecorator';

export class TreasuryRewardsRoundClaimRepository {
  constructor(private readonly model = TreasuryRewardsRoundClaimEntity) {}

  /**
   * Записывает одну выплату по Treasury_RoundClaimed.
   * burned и paid приходят строками и здесь переводятся в Decimal128.
   * burned - сколько поинтов сожгли, paid - сколько токенов получили.
   * Ключ идемпотентности - уникальный индекс по transactionHash + logIndex.
   */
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

  /**
   * Все выплаты конкретного раунда, новые сверху.
   */
  @TraceDecorator()
  async findByRound(chainId: string, roundId: string, limit: number = 100, offset: number = 0) {
    return await this.model
      .find({ chainId, roundId })
      .sort({ createdAt: -1 })
      .skip(offset)
      .limit(limit)
      .lean();
  }

  /**
   * Все выплаты конкретного кошелька, новые сверху.
   */
  @TraceDecorator()
  async findByUser(user: string, chainId: string, limit: number = 100, offset: number = 0) {
    return await this.model
      .find({ chainId, user })
      .sort({ createdAt: -1 })
      .skip(offset)
      .limit(limit)
      .lean();
  }

  /**
   * Постраничная выборка выплат по произвольному фильтру.
   */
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
