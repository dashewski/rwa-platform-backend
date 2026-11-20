import type { FilterQuery, SortOrder } from 'mongoose';
import mongoose from 'mongoose';
import { TreasuryRewardsRoundEntity } from '../models/entity/treasuryRewardsRound.entity';
import type { ITreasuryRewardsRoundEntity } from '../models/entity/treasuryRewardsRound.entity';
import { TraceDecorator } from '@shared/monitoring/src/traceDecorator';

export class TreasuryRewardsRoundRepository {
  constructor(private readonly model = TreasuryRewardsRoundEntity) {}

  /**
   * Создаёт раунд из Treasury_RoundOpened.
   * totalTokenAmount и totalPointsAmount приходят строками и здесь переводятся в Decimal128.
   * burnedPointsAmount и isStoped не передаются: дефолты 0 и false.
   */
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

  /**
   * Прибавляет сожжённые поинты к раунду по Treasury_RoundClaimed.
   * burned приходит строкой и здесь переводится в Decimal128.
   * $inc, а не $set: событие несёт дельту одного клейма, а в базе накапливается сумма.
   */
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

  /**
   * Ставит isStoped = true по Treasury_RoundStopped. Остальные поля раунда не меняются.
   */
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

  /**
   * Отдаёт раунд по номеру в конкретной сети. Decimal128 в полях сумм остаётся как есть.
   */
  @TraceDecorator()
  async findOne(chainId: string, roundId: string) {
    return await this.model.findOne({ chainId, roundId }).lean();
  }

  /**
   * Постраничная выборка раундов по произвольному фильтру.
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
