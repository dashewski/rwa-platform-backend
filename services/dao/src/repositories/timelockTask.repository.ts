import type { FilterQuery, SortOrder } from 'mongoose';
import { TimelockTaskEntity } from '../models/entity/timelockTask.entity';
import type { ITimelockTaskEntity } from '../models/entity/timelockTask.entity';
import { TraceDecorator } from '@shared/monitoring/src/traceDecorator';

export class TimelockTaskRepository {
  constructor(private readonly model = TimelockTaskEntity) {}

  /**
   * Записывает задачу из Timelock_TransactionQueued.
   * executed и cancelled не передаются: дефолт false.
   * creationTx/creationBlockNumber/creationLogIndex обязательны, по ним же уникальный ключ идемпотентности.
   */
  @TraceDecorator()
  async create(
    data: Pick<
      ITimelockTaskEntity,
      'target' | 'data' | 'eta' | 'chainId' | 'creationTx' | 'creationBlockNumber' | 'creationLogIndex'
    >,
  ) {
    const doc = await this.model.create(data);
    return doc.toObject();
  }

  /**
   * Ставит executed = true и заполняет execute-координаты из Timelock_TransactionExecuted.
   * Ищем по chainId + target + data + eta: своего id у задачи нет, а это ровно те три поля,
   * из которых контракт считает txHash, и которые несёт событие исполнения.
   */
  @TraceDecorator()
  async setExecuted(
    chainId: string,
    target: string,
    data: string,
    eta: number,
    executeTx: string,
    executeBlockNumber: number,
    executeLogIndex: number,
  ) {
    const doc = await this.model
      .findOneAndUpdate(
        { chainId, target, data, eta },
        {
          $set: {
            executed: true,
            executeTx,
            executeBlockNumber,
            executeLogIndex,
          },
        },
        { new: true },
      )
      .lean();

    return doc;
  }

  /**
   * Ставит cancelled = true и заполняет cancelled-координаты из Timelock_TransactionCancelled.
   * Это отдельная транзакция отмены, поэтому execute-поля не трогаем вовсе.
   */
  @TraceDecorator()
  async setCancelled(
    chainId: string,
    target: string,
    data: string,
    eta: number,
    cancelledTx: string,
    cancelledBlockNumber: number,
    cancelledLogIndex: number,
  ) {
    const doc = await this.model
      .findOneAndUpdate(
        { chainId, target, data, eta },
        {
          $set: {
            cancelled: true,
            cancelledTx,
            cancelledBlockNumber,
            cancelledLogIndex,
          },
        },
        { new: true },
      )
      .lean();

    return doc;
  }

  /**
   * Постраничная выборка задач по произвольному фильтру.
   * Для "что висит в таймлоке" фильтр вида { executed: false, cancelled: false }.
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
