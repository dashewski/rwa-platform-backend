import type { FilterQuery, SortOrder } from 'mongoose';
import mongoose from 'mongoose';
import { TreasuryWithdrawalHistoryEntity } from '../models/entity/treasuryWithdrawalHistory.entity';
import type { ITreasuryWithdrawalHistoryEntity } from '../models/entity/treasuryWithdrawalHistory.entity';
import { TraceDecorator } from '@shared/monitoring/src/traceDecorator';

export class TreasuryWithdrawalHistoryRepository {
  constructor(private readonly model = TreasuryWithdrawalHistoryEntity) {}

  /**
   * Записывает один вывод из трежари по Treasury_Withdrawal.
   * amount приходит строкой и здесь переводится в Decimal128.
   * Ключ идемпотентности - уникальный индекс по transactionHash + logIndex.
   */
  @TraceDecorator()
  async create(
    data: Pick<
      ITreasuryWithdrawalHistoryEntity,
      'to' | 'token' | 'chainId' | 'transactionHash' | 'logIndex' | 'blockNumber'
    > & {
      amount: string;
    },
  ) {
    const doc = await this.model.create({
      ...data,
      amount: mongoose.Types.Decimal128.fromString(data.amount),
    });
    return doc.toObject();
  }

  /**
   * Все выводы на конкретный адрес, новые сверху.
   */
  @TraceDecorator()
  async findByRecipient(to: string, chainId: string, limit: number = 100, offset: number = 0) {
    return await this.model
      .find({ chainId, to })
      .sort({ createdAt: -1 })
      .skip(offset)
      .limit(limit)
      .lean();
  }

  /**
   * Постраничная выборка выводов по произвольному фильтру.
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
