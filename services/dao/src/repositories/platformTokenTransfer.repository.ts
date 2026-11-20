import type { FilterQuery, SortOrder } from 'mongoose';
import mongoose from 'mongoose';
import { PlatformTokenTransferEntity } from '../models/entity/platformTokenTransfer.entity';
import type { IPlatformTokenTransferEntity } from '../models/entity/platformTokenTransfer.entity';
import { TraceDecorator } from '@shared/monitoring/src/traceDecorator';

export class PlatformTokenTransferRepository {
  constructor(private readonly model = PlatformTokenTransferEntity) {}

  /**
   * Записывает один перевод PlatformToken как есть, без агрегации.
   * amount приходит строкой и здесь переводится в Decimal128.
   * Ключ идемпотентности - уникальный индекс по transactionHash + logIndex, повторная вставка того же события упадёт.
   */
  @TraceDecorator()
  async create(
    data: Pick<
      IPlatformTokenTransferEntity,
      'from' | 'to' | 'tokenAddress' | 'chainId' | 'transactionHash' | 'logIndex' | 'blockNumber'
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
   * История переводов кошелька в обе стороны: он был отправителем или получателем.
   * Возвращает сырые документы, Decimal128 остаётся как есть.
   */
  @TraceDecorator()
  async findByUser(user: string, chainId: string, limit: number = 100, offset: number = 0) {
    return await this.model
      .find({ chainId, $or: [{ from: user }, { to: user }] })
      .sort({ createdAt: -1 })
      .skip(offset)
      .limit(limit)
      .lean();
  }

  /**
   * Постраничная выборка переводов по произвольному фильтру.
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
