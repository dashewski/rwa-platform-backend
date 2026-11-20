import type { FilterQuery, SortOrder } from 'mongoose';
import mongoose from 'mongoose';
import { ProposalVoteEntity } from '../models/entity/proposalVote.entity';
import type { IProposalVoteEntity } from '../models/entity/proposalVote.entity';
import { TraceDecorator } from '@shared/monitoring/src/traceDecorator';

export class ProposalVoteRepository {
  constructor(private readonly model = ProposalVoteEntity) {}

  /**
   * Записывает один голос из Governance_VoteCast.
   * weight приходит строкой и здесь переводится в Decimal128.
   * Ключ идемпотентности - уникальный индекс по chainId + proposalId + voter: один кошелёк голосует по предложению один раз.
   */
  @TraceDecorator()
  async create(
    data: Pick<
      IProposalVoteEntity,
      'proposalId' | 'voter' | 'support' | 'reason' | 'chainId' | 'transactionHash' | 'logIndex' | 'blockNumber'
    > & {
      weight: string;
    },
  ) {
    const doc = await this.model.create({
      ...data,
      weight: mongoose.Types.Decimal128.fromString(data.weight),
    });
    return doc.toObject();
  }

  /**
   * Все голоса по одному предложению, старые сверху.
   * По ним считается tally на чтении, отдельной суммы в базе нет.
   */
  @TraceDecorator()
  async findByProposal(chainId: string, proposalId: string) {
    return await this.model.find({ chainId, proposalId }).sort({ createdAt: 'asc' }).lean();
  }

  /**
   * Все голоса одного кошелька, новые сверху.
   */
  @TraceDecorator()
  async findByVoter(voter: string, chainId: string, limit: number = 100, offset: number = 0) {
    return await this.model
      .find({ chainId, voter })
      .sort({ createdAt: -1 })
      .skip(offset)
      .limit(limit)
      .lean();
  }

  /**
   * Постраничная выборка голосов по произвольному фильтру.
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
