import type { FilterQuery, SortOrder } from 'mongoose';
import mongoose from 'mongoose';
import { ProposalVoteEntity } from '../models/entity/proposalVote.entity';
import type { IProposalVoteEntity } from '../models/entity/proposalVote.entity';
import { TraceDecorator } from '@shared/monitoring/src/traceDecorator';

export class ProposalVoteRepository {
  constructor(private readonly model = ProposalVoteEntity) {}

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

  @TraceDecorator()
  async findByProposal(chainId: string, proposalId: string) {
    return await this.model.find({ chainId, proposalId }).sort({ createdAt: 'asc' }).lean();
  }

  @TraceDecorator()
  async findByVoter(voter: string, chainId: string, limit: number = 100, offset: number = 0) {
    return await this.model
      .find({ chainId, voter })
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
