import type { FilterQuery, SortOrder } from 'mongoose';
import mongoose from 'mongoose';
import { DaoUserEntity } from '../models/entity/daoUser.entity';
import type { IDaoUserEntity } from '../models/entity/daoUser.entity';
import { TraceDecorator } from '@shared/monitoring/src/traceDecorator';

export class DaoUserRepository {
  constructor(private readonly model = DaoUserEntity) {}

  /**
   * Создаёт документ пользователя с нулевыми балансами и локом.
   * Вызывается при первом появлении кошелька в любом событии, чтобы дальше можно было инкрементить, а не делать upsert каждый раз.
   */
  @TraceDecorator()
  async create(data: Pick<IDaoUserEntity, 'user' | 'chainId'>) {
    const doc = await this.model.create(data);
    return doc.toObject();
  }

  /**
   * Инкрементит свободный баланс PlatformToken на дельту перевода.
   * delta приходит строкой и здесь переводится в Decimal128; знак передаёт вызывающий.
   * Вызывается дважды на PlatformToken_Transfer: для from с минусом, для to с плюсом.
   */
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

  /**
   * Перезаписывает застейканную сумму абсолютным значением из события.
   * amount приходит строкой и здесь переводится в Decimal128.
   * Не инкремент: DaoStaking эмитит newVotingPower как уже посчитанный stakedAmount после операции.
   */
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

  /**
   * Перезаписывает закрытые поинты и начало нового периода значениями из события.
   * accruedPoints приходит абсолютным post-state (accruedPoints[user] в DaoStaking после +=),
   * nowStakeTime - block.timestamp того же события, поэтому повторная доставка даёт те же числа.
   */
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

  /**
   * Прибавляет сожжённые поинты к burnedPoints по Treasury_RoundClaimed.burned.
   * Событие несёт дельту одного клейма, а burnedPoints[user] в контракте копится суммой.
   */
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

  /**
   * Перезаписывает момент разблокировки стейка из DaoStaking_TokensLocked.unlockTimestamp.
   * Контракт эмитит событие только когда новый лок больше текущего, поэтому значение только растёт.
   */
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

  /**
   * Отдаёт документ пользователя по адресу и сети, или null если кошелька ещё не видели.
   * Decimal128 в полях сумм остаётся как есть.
   */
  @TraceDecorator()
  async findOne(user: string, chainId: string) {
    return await this.model.findOne({ user, chainId }).lean();
  }

  /**
   * Постраничная выборка пользователей по произвольному фильтру. Нужна для чтения наружу.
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
