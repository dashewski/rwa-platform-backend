import type { FilterQuery, SortOrder } from 'mongoose';
import { TimelockTaskEntity } from '../models/entity/timelockTask.entity';
import type { ITimelockTaskEntity } from '../models/entity/timelockTask.entity';
import { TraceDecorator } from '@shared/monitoring/src/traceDecorator';

export class TimelockTaskRepository {
  constructor(private readonly model = TimelockTaskEntity) {}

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
