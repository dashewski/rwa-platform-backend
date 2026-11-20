import type { FilterQuery, SortOrder } from 'mongoose';
import { ProposalEntity } from '../models/entity/proposal.entity';
import type { IProposalEntity } from '../models/entity/proposal.entity';
import { TraceDecorator } from '@shared/monitoring/src/traceDecorator';

export class ProposalRepository {
  constructor(private readonly model = ProposalEntity) {}

  /**
   * Создаёт предложение из Governance_ProposalCreated.
   * executed и cancelled не передаются: у них дефолт false, а в самом событии они тоже всегда false.
   */
  @TraceDecorator()
  async create(
    data: Pick<
      IProposalEntity,
      | 'proposalId'
      | 'proposer'
      | 'target'
      | 'data'
      | 'description'
      | 'creationTime'
      | 'endTime'
      | 'chainId'
      | 'transactionHash'
      | 'logIndex'
      | 'blockNumber'
    >,
  ) {
    const doc = await this.model.create(data);
    return doc.toObject();
  }

  /**
   * Ставит executed = true по Governance_ProposalExecuted.
   * Ищем по chainId и proposalId, потому что номера предложений начинаются с 1 в каждой сети.
   */
  @TraceDecorator()
  async setExecuted(chainId: string, proposalId: string) {
    const doc = await this.model
      .findOneAndUpdate(
        { chainId, proposalId },
        { $set: { executed: true } },
        { new: true },
      )
      .lean();

    return doc;
  }

  /**
   * Ставит cancelled = true по Governance_ProposalCancelled.
   */
  @TraceDecorator()
  async setCancelled(chainId: string, proposalId: string) {
    const doc = await this.model
      .findOneAndUpdate(
        { chainId, proposalId },
        { $set: { cancelled: true } },
        { new: true },
      )
      .lean();

    return doc;
  }

  /**
   * Отдаёт предложение по номеру в конкретной сети.
   */
  @TraceDecorator()
  async findOne(chainId: string, proposalId: string) {
    return await this.model.findOne({ chainId, proposalId }).lean();
  }

  /**
   * Постраничная выборка предложений по произвольному фильтру.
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
