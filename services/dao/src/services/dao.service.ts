import mongoose from 'mongoose';
import type { SortOrder } from 'mongoose';
import { DaoUserRepository } from '../repositories/daoUser.repository';
import { PlatformTokenTransferRepository } from '../repositories/platformTokenTransfer.repository';
import { StakingHistoryRepository } from '../repositories/stakingHistory.repository';
import { ProposalRepository } from '../repositories/proposal.repository';
import { ProposalVoteRepository } from '../repositories/proposalVote.repository';
import { TimelockTaskRepository } from '../repositories/timelockTask.repository';
import { TreasuryWithdrawalHistoryRepository } from '../repositories/treasuryWithdrawalHistory.repository';
import { TreasuryRewardsRoundRepository } from '../repositories/treasuryRewardsRound.repository';
import { TreasuryRewardsRoundClaimRepository } from '../repositories/treasuryRewardsRoundClaim.repository';
import type { IDaoUserEntity } from '../models/entity/daoUser.entity';
import type { IPlatformTokenTransferEntity } from '../models/entity/platformTokenTransfer.entity';
import type { IStakingHistoryEntity } from '../models/entity/stakingHistory.entity';
import type { IProposalEntity } from '../models/entity/proposal.entity';
import type { IProposalVoteEntity } from '../models/entity/proposalVote.entity';
import type { ITimelockTaskEntity } from '../models/entity/timelockTask.entity';
import type { ITreasuryWithdrawalHistoryEntity } from '../models/entity/treasuryWithdrawalHistory.entity';
import type { ITreasuryRewardsRoundEntity } from '../models/entity/treasuryRewardsRound.entity';
import type { ITreasuryRewardsRoundClaimEntity } from '../models/entity/treasuryRewardsRoundClaim.entity';
import type { BlockchainEvent } from '@shared/blockchain';
import { TraceDecorator } from '@shared/monitoring/src/traceDecorator';
import { MetricsDecorator } from '@shared/monitoring/src/metricsDecorator';
import { LogDecorator } from '@shared/monitoring/src/logDecorator';
import { setSpanAttributes } from '@shared/monitoring/src/tracing';

const ZERO_ADDRESS = '0x0000000000000000000000000000000000000000';
const POINTS_YEAR_SECONDS = 365n * 24n * 60n * 60n;

/**
 * DAO event handlers.
 *
 * Handlers receive the full blockchain event: decoded contract fields live in
 * `event.data` (exactly as the contracts emit them), while the envelope
 * (chainId, transactionHash, logIndex, blockNumber) sits on the root.
 */
export class DaoService {
  constructor(
    private readonly daoUserRepository: DaoUserRepository,
    private readonly platformTokenTransferRepository: PlatformTokenTransferRepository,
    private readonly stakingHistoryRepository: StakingHistoryRepository,
    private readonly proposalRepository: ProposalRepository,
    private readonly proposalVoteRepository: ProposalVoteRepository,
    private readonly timelockTaskRepository: TimelockTaskRepository,
    private readonly treasuryWithdrawalHistoryRepository: TreasuryWithdrawalHistoryRepository,
    private readonly treasuryRewardsRoundRepository: TreasuryRewardsRoundRepository,
    private readonly treasuryRewardsRoundClaimRepository: TreasuryRewardsRoundClaimRepository,
  ) {
    mongoose.set('transactionAsyncLocalStorage', true);
  }

  /**
   * Process PlatformToken_Transfer event.
   * Writes the transfer to the history and mirrors the free balance of both sides.
   */
  @TraceDecorator()
  @MetricsDecorator()
  @LogDecorator({
    args: (a) => ({
      emittedFrom: a[0].data.emittedFrom,
      from: a[0].data.from,
      to: a[0].data.to,
      chainId: a[0].chainId,
      transactionHash: a[0].transactionHash,
      logIndex: a[0].logIndex,
    }),
  })
  async processPlatformTokenTransfer(
    event: BlockchainEvent<{
      emittedFrom: string;
      from: string;
      to: string;
      amount: string;
    }>,
    commitInbox: () => Promise<void>,
  ) {
    setSpanAttributes({
      wallet: event.data.from,
      chainId: String(event.chainId),
      transactionHash: event.transactionHash,
    });
    await mongoose.connection.transaction(async () => {
      await this.platformTokenTransferRepository.create({
        from: event.data.from,
        to: event.data.to,
        tokenAddress: event.data.emittedFrom,
        amount: event.data.amount,
        chainId: String(event.chainId),
        transactionHash: event.transactionHash,
        logIndex: event.logIndex,
        blockNumber: event.blockNumber,
      });

      // Mints and burns move the supply instead of a wallet balance, so the zero
      // address must not get a DaoUser document of its own.
      if (event.data.from !== ZERO_ADDRESS) {
        await this.daoUserRepository.incrementBalance(
          event.data.from,
          String(event.chainId),
          `-${event.data.amount}`,
        );
      }
      if (event.data.to !== ZERO_ADDRESS) {
        await this.daoUserRepository.incrementBalance(
          event.data.to,
          String(event.chainId),
          event.data.amount,
        );
      }

      await commitInbox();
    });
  }

  /**
   * Process DaoStaking_TokensStaked event.
   * Writes the operation to the history and mirrors the absolute stake amount.
   */
  @TraceDecorator()
  @MetricsDecorator()
  @LogDecorator({
    args: (a) => ({
      emittedFrom: a[0].data.emittedFrom,
      staker: a[0].data.staker,
      chainId: a[0].chainId,
      transactionHash: a[0].transactionHash,
      logIndex: a[0].logIndex,
    }),
  })
  async processTokensStaked(
    event: BlockchainEvent<{
      emittedFrom: string;
      staker: string;
      amount: string;
      newVotingPower: string;
      newAccruedPoints: string;
    }>,
    commitInbox: () => Promise<void>,
  ) {
    setSpanAttributes({
      wallet: event.data.staker,
      chainId: String(event.chainId),
      transactionHash: event.transactionHash,
    });
    await mongoose.connection.transaction(async () => {
      await this.stakingHistoryRepository.create({
        staker: event.data.staker,
        type: 'stake',
        amount: event.data.amount,
        newVotingPower: event.data.newVotingPower,
        chainId: String(event.chainId),
        transactionHash: event.transactionHash,
        logIndex: event.logIndex,
        blockNumber: event.blockNumber,
      });

      // The event carries the post-event state of the contract: accruedPoints
      // after the period was closed, and the stake it now stands on. Both are
      // written absolutely, so a redelivery cannot double-count the period.
      await this.daoUserRepository.setPointsState(
        event.data.staker,
        String(event.chainId),
        event.data.newAccruedPoints,
        event.timestamp,
      );

      // The event carries the full post-event stake, so mirror it as-is instead
      // of accumulating deltas; events arrive strictly in chain order.
      await this.daoUserRepository.setStakedAmount(
        event.data.staker,
        String(event.chainId),
        event.data.newVotingPower,
      );

      await commitInbox();
    });
  }

  /**
   * Process DaoStaking_TokensUnstaked event.
   * Writes the operation to the history and mirrors the absolute stake amount.
   */
  @TraceDecorator()
  @MetricsDecorator()
  @LogDecorator({
    args: (a) => ({
      emittedFrom: a[0].data.emittedFrom,
      staker: a[0].data.staker,
      chainId: a[0].chainId,
      transactionHash: a[0].transactionHash,
      logIndex: a[0].logIndex,
    }),
  })
  async processTokensUnstaked(
    event: BlockchainEvent<{
      emittedFrom: string;
      staker: string;
      amount: string;
      newVotingPower: string;
      newAccruedPoints: string;
    }>,
    commitInbox: () => Promise<void>,
  ) {
    setSpanAttributes({
      wallet: event.data.staker,
      chainId: String(event.chainId),
      transactionHash: event.transactionHash,
    });
    await mongoose.connection.transaction(async () => {
      await this.stakingHistoryRepository.create({
        staker: event.data.staker,
        type: 'unstake',
        amount: event.data.amount,
        newVotingPower: event.data.newVotingPower,
        chainId: String(event.chainId),
        transactionHash: event.transactionHash,
        logIndex: event.logIndex,
        blockNumber: event.blockNumber,
      });

      // Same absolute write as on stake: the contract already closed the period.
      await this.daoUserRepository.setPointsState(
        event.data.staker,
        String(event.chainId),
        event.data.newAccruedPoints,
        event.timestamp,
      );

      await this.daoUserRepository.setStakedAmount(
        event.data.staker,
        String(event.chainId),
        event.data.newVotingPower,
      );

      await commitInbox();
    });
  }

  /**
   * Process DaoStaking_TokensLocked event.
   * Governance locks the voter's stake until the proposal end; the event carries
   * the resulting voting lock timestamp, which is the max of all prior locks.
   */
  @TraceDecorator()
  @MetricsDecorator()
  @LogDecorator({
    args: (a) => ({
      emittedFrom: a[0].data.emittedFrom,
      user: a[0].data.user,
      chainId: a[0].chainId,
      transactionHash: a[0].transactionHash,
      logIndex: a[0].logIndex,
    }),
  })
  async processTokensLocked(
    event: BlockchainEvent<{
      emittedFrom: string;
      user: string;
      unlockTimestamp: string;
    }>,
    commitInbox: () => Promise<void>,
  ) {
    setSpanAttributes({
      wallet: event.data.user,
      chainId: String(event.chainId),
      transactionHash: event.transactionHash,
    });
    await mongoose.connection.transaction(async () => {
      await this.daoUserRepository.setStakingLockTimestamp(
        event.data.user,
        String(event.chainId),
        Number(event.data.unlockTimestamp),
      );
      await commitInbox();
    });
  }

  /**
   * Process Governance_ProposalCreated event.
   */
  @TraceDecorator()
  @MetricsDecorator()
  @LogDecorator({
    args: (a) => ({
      emittedFrom: a[0].data.emittedFrom,
      proposalId: a[0].data.proposalId,
      chainId: a[0].chainId,
      transactionHash: a[0].transactionHash,
      logIndex: a[0].logIndex,
    }),
  })
  async processProposalCreated(
    event: BlockchainEvent<{
      emittedFrom: string;
      proposalId: string;
      proposer: string;
      target: string;
      data: string;
      description: string;
      creationTime: string;
      endTime: string;
    }>,
    commitInbox: () => Promise<void>,
  ) {
    setSpanAttributes({
      wallet: event.data.proposer,
      proposalId: event.data.proposalId,
      chainId: String(event.chainId),
      transactionHash: event.transactionHash,
    });
    await mongoose.connection.transaction(async () => {
      await this.proposalRepository.create({
        proposalId: event.data.proposalId,
        proposer: event.data.proposer,
        target: event.data.target,
        data: event.data.data,
        description: event.data.description,
        creationTime: Number(event.data.creationTime),
        endTime: Number(event.data.endTime),
        chainId: String(event.chainId),
        transactionHash: event.transactionHash,
        logIndex: event.logIndex,
        blockNumber: event.blockNumber,
      });
      await commitInbox();
    });
  }

  /**
   * Process Governance_ProposalExecuted event.
   */
  @TraceDecorator()
  @MetricsDecorator()
  @LogDecorator({
    args: (a) => ({
      emittedFrom: a[0].data.emittedFrom,
      proposalId: a[0].data.proposalId,
      chainId: a[0].chainId,
      transactionHash: a[0].transactionHash,
      logIndex: a[0].logIndex,
    }),
  })
  async processProposalExecuted(
    event: BlockchainEvent<{
      emittedFrom: string;
      proposalId: string;
      executor: string;
    }>,
    commitInbox: () => Promise<void>,
  ) {
    setSpanAttributes({
      proposalId: event.data.proposalId,
      chainId: String(event.chainId),
      transactionHash: event.transactionHash,
    });
    await mongoose.connection.transaction(async () => {
      await this.proposalRepository.setExecuted(String(event.chainId), event.data.proposalId);
      await commitInbox();
    });
  }

  /**
   * Process Governance_ProposalCancelled event.
   */
  @TraceDecorator()
  @MetricsDecorator()
  @LogDecorator({
    args: (a) => ({
      emittedFrom: a[0].data.emittedFrom,
      proposalId: a[0].data.proposalId,
      chainId: a[0].chainId,
      transactionHash: a[0].transactionHash,
      logIndex: a[0].logIndex,
    }),
  })
  async processProposalCancelled(
    event: BlockchainEvent<{
      emittedFrom: string;
      proposalId: string;
      canceller: string;
    }>,
    commitInbox: () => Promise<void>,
  ) {
    setSpanAttributes({
      proposalId: event.data.proposalId,
      chainId: String(event.chainId),
      transactionHash: event.transactionHash,
    });
    await mongoose.connection.transaction(async () => {
      await this.proposalRepository.setCancelled(String(event.chainId), event.data.proposalId);
      await commitInbox();
    });
  }

  /**
   * Process Governance_VoteCast event.
   */
  @TraceDecorator()
  @MetricsDecorator()
  @LogDecorator({
    args: (a) => ({
      emittedFrom: a[0].data.emittedFrom,
      proposalId: a[0].data.proposalId,
      chainId: a[0].chainId,
      transactionHash: a[0].transactionHash,
      logIndex: a[0].logIndex,
    }),
  })
  async processVoteCast(
    event: BlockchainEvent<{
      emittedFrom: string;
      proposalId: string;
      voter: string;
      support: boolean;
      weight: string;
      reason: string;
    }>,
    commitInbox: () => Promise<void>,
  ) {
    setSpanAttributes({
      wallet: event.data.voter,
      proposalId: event.data.proposalId,
      chainId: String(event.chainId),
      transactionHash: event.transactionHash,
    });
    await mongoose.connection.transaction(async () => {
      await this.proposalVoteRepository.create({
        proposalId: event.data.proposalId,
        voter: event.data.voter,
        support: event.data.support,
        weight: event.data.weight,
        reason: event.data.reason,
        chainId: String(event.chainId),
        transactionHash: event.transactionHash,
        logIndex: event.logIndex,
        blockNumber: event.blockNumber,
      });
      await commitInbox();
    });
  }

  /**
   * Process Timelock_TransactionQueued event.
   */
  @TraceDecorator()
  @MetricsDecorator()
  @LogDecorator({
    args: (a) => ({
      emittedFrom: a[0].data.emittedFrom,
      txHash: a[0].data.txHash,
      chainId: a[0].chainId,
      transactionHash: a[0].transactionHash,
      logIndex: a[0].logIndex,
    }),
  })
  async processTransactionQueued(
    event: BlockchainEvent<{
      emittedFrom: string;
      txHash: string;
      target: string;
      data: string;
      eta: string;
    }>,
    commitInbox: () => Promise<void>,
  ) {
    setSpanAttributes({
      chainId: String(event.chainId),
      transactionHash: event.transactionHash,
    });
    await mongoose.connection.transaction(async () => {
      await this.timelockTaskRepository.create({
        target: event.data.target,
        data: event.data.data,
        eta: Number(event.data.eta),
        chainId: String(event.chainId),
        creationTx: event.transactionHash,
        creationBlockNumber: event.blockNumber,
        creationLogIndex: event.logIndex,
      });
      await commitInbox();
    });
  }

  /**
   * Process Timelock_TransactionExecuted event.
   */
  @TraceDecorator()
  @MetricsDecorator()
  @LogDecorator({
    args: (a) => ({
      emittedFrom: a[0].data.emittedFrom,
      txHash: a[0].data.txHash,
      chainId: a[0].chainId,
      transactionHash: a[0].transactionHash,
      logIndex: a[0].logIndex,
    }),
  })
  async processTransactionExecuted(
    event: BlockchainEvent<{
      emittedFrom: string;
      txHash: string;
      target: string;
      data: string;
      eta: string;
    }>,
    commitInbox: () => Promise<void>,
  ) {
    setSpanAttributes({
      chainId: String(event.chainId),
      transactionHash: event.transactionHash,
    });
    await mongoose.connection.transaction(async () => {
      await this.timelockTaskRepository.setExecuted(
        String(event.chainId),
        event.data.target,
        event.data.data,
        Number(event.data.eta),
        event.transactionHash,
        event.blockNumber,
        event.logIndex,
      );
      await commitInbox();
    });
  }

  /**
   * Process Timelock_TransactionCancelled event.
   */
  @TraceDecorator()
  @MetricsDecorator()
  @LogDecorator({
    args: (a) => ({
      emittedFrom: a[0].data.emittedFrom,
      txHash: a[0].data.txHash,
      chainId: a[0].chainId,
      transactionHash: a[0].transactionHash,
      logIndex: a[0].logIndex,
    }),
  })
  async processTransactionCancelled(
    event: BlockchainEvent<{
      emittedFrom: string;
      txHash: string;
      target: string;
      data: string;
      eta: string;
    }>,
    commitInbox: () => Promise<void>,
  ) {
    setSpanAttributes({
      chainId: String(event.chainId),
      transactionHash: event.transactionHash,
    });
    await mongoose.connection.transaction(async () => {
      await this.timelockTaskRepository.setCancelled(
        String(event.chainId),
        event.data.target,
        event.data.data,
        Number(event.data.eta),
        event.transactionHash,
        event.blockNumber,
        event.logIndex,
      );
      await commitInbox();
    });
  }

  /**
   * Process Treasury_Withdrawal event.
   */
  @TraceDecorator()
  @MetricsDecorator()
  @LogDecorator({
    args: (a) => ({
      emittedFrom: a[0].data.emittedFrom,
      to: a[0].data.to,
      chainId: a[0].chainId,
      transactionHash: a[0].transactionHash,
      logIndex: a[0].logIndex,
    }),
  })
  async processTreasuryWithdrawal(
    event: BlockchainEvent<{
      emittedFrom: string;
      to: string;
      token: string;
      amount: string;
    }>,
    commitInbox: () => Promise<void>,
  ) {
    setSpanAttributes({
      wallet: event.data.to,
      chainId: String(event.chainId),
      transactionHash: event.transactionHash,
    });
    await mongoose.connection.transaction(async () => {
      await this.treasuryWithdrawalHistoryRepository.create({
        to: event.data.to,
        token: event.data.token,
        amount: event.data.amount,
        chainId: String(event.chainId),
        transactionHash: event.transactionHash,
        logIndex: event.logIndex,
        blockNumber: event.blockNumber,
      });
      await commitInbox();
    });
  }

  /**
   * Process Treasury_RoundOpened event.
   */
  @TraceDecorator()
  @MetricsDecorator()
  @LogDecorator({
    args: (a) => ({
      emittedFrom: a[0].data.emittedFrom,
      roundId: a[0].data.roundId,
      chainId: a[0].chainId,
      transactionHash: a[0].transactionHash,
      logIndex: a[0].logIndex,
    }),
  })
  async processRoundOpened(
    event: BlockchainEvent<{
      emittedFrom: string;
      roundId: string;
      token: string;
      totalTokenAmount: string;
      totalPointsAmount: string;
      deadline: string;
    }>,
    commitInbox: () => Promise<void>,
  ) {
    setSpanAttributes({
      roundId: event.data.roundId,
      chainId: String(event.chainId),
      transactionHash: event.transactionHash,
    });
    await mongoose.connection.transaction(async () => {
      await this.treasuryRewardsRoundRepository.create({
        roundId: event.data.roundId,
        token: event.data.token,
        totalTokenAmount: event.data.totalTokenAmount,
        totalPointsAmount: event.data.totalPointsAmount,
        deadline: Number(event.data.deadline),
        chainId: String(event.chainId),
        transactionHash: event.transactionHash,
        logIndex: event.logIndex,
        blockNumber: event.blockNumber,
      });
      await commitInbox();
    });
  }

  /**
   * Process Treasury_RoundClaimed event.
   * Writes the claim to the history and moves the round's burned points counter.
   */
  @TraceDecorator()
  @MetricsDecorator()
  @LogDecorator({
    args: (a) => ({
      emittedFrom: a[0].data.emittedFrom,
      roundId: a[0].data.roundId,
      user: a[0].data.user,
      chainId: a[0].chainId,
      transactionHash: a[0].transactionHash,
      logIndex: a[0].logIndex,
    }),
  })
  async processRoundClaimed(
    event: BlockchainEvent<{
      emittedFrom: string;
      roundId: string;
      user: string;
      token: string;
      burned: string;
      paid: string;
    }>,
    commitInbox: () => Promise<void>,
  ) {
    setSpanAttributes({
      wallet: event.data.user,
      roundId: event.data.roundId,
      chainId: String(event.chainId),
      transactionHash: event.transactionHash,
    });
    await mongoose.connection.transaction(async () => {
      await this.treasuryRewardsRoundClaimRepository.create({
        roundId: event.data.roundId,
        user: event.data.user,
        token: event.data.token,
        burned: event.data.burned,
        paid: event.data.paid,
        chainId: String(event.chainId),
        transactionHash: event.transactionHash,
        logIndex: event.logIndex,
        blockNumber: event.blockNumber,
      });

      await this.treasuryRewardsRoundRepository.incrementBurnedPoints(
        String(event.chainId),
        event.data.roundId,
        event.data.burned,
      );

      // The round counter is per round; the wallet's own burned total lives on the
      // user row, so a claim has to grow both.
      await this.daoUserRepository.addBurnedPoints(
        event.data.user,
        String(event.chainId),
        event.data.burned,
      );

      await commitInbox();
    });
  }

  /**
   * Process Treasury_RoundStopped event.
   */
  @TraceDecorator()
  @MetricsDecorator()
  @LogDecorator({
    args: (a) => ({
      emittedFrom: a[0].data.emittedFrom,
      roundId: a[0].data.roundId,
      chainId: a[0].chainId,
      transactionHash: a[0].transactionHash,
      logIndex: a[0].logIndex,
    }),
  })
  async processRoundStopped(
    event: BlockchainEvent<{
      emittedFrom: string;
      roundId: string;
      burnedPointsAmount: string;
      burnedTokenAmount: string;
      stoppedAt: string;
    }>,
    commitInbox: () => Promise<void>,
  ) {
    setSpanAttributes({
      roundId: event.data.roundId,
      chainId: String(event.chainId),
      transactionHash: event.transactionHash,
    });
    await mongoose.connection.transaction(async () => {
      await this.treasuryRewardsRoundRepository.setStoped(
        String(event.chainId),
        event.data.roundId,
      );
      await commitInbox();
    });
  }

  // Mapping methods
  private mapDaoUser(daoUser: IDaoUserEntity) {
    const accruedPoints = daoUser.accruedPoints?.toString() ?? '0';
    const burnedPoints = daoUser.burnedPoints?.toString() ?? '0';
    const currentPoints = this.nowStakePoints(daoUser);
    const totalPoints = (BigInt(accruedPoints) + BigInt(currentPoints)).toString();
    const availablePoints = (BigInt(totalPoints) - BigInt(burnedPoints)).toString();

    return {
      id: daoUser._id.toString(),
      user: daoUser.user,
      platformTokenBalance: daoUser.platformTokenBalance?.toString() ?? '0',
      platformTokenStakedAmount: daoUser.platformTokenStakedAmount?.toString() ?? '0',
      stakingLockTimestamp: daoUser.stakingLockTimestamp,
      // Raw columns. nowStakeTime is the input for currentPoints and stays in the
      // schema rather than the response, since it is a start marker, not a balance.
      accruedPoints,
      burnedPoints,
      // Derived on every read, never stored.
      currentPoints,
      totalPoints,
      availablePoints,
      votingPower: this.votingPower(daoUser),
      chainId: daoUser.chainId,
      createdAt: daoUser.createdAt,
      updatedAt: daoUser.updatedAt,
    };
  }

  /**
   * stakedAmount * (now - nowStakeTime) / 365 days, matching DaoStaking.getNowStakePoints.
   * Uses wall clock time: the row is read off-chain and there is no block to read
   * a timestamp from at this layer.
   */
  private nowStakePoints(daoUser: IDaoUserEntity): string {
    const staked = BigInt(daoUser.platformTokenStakedAmount?.toString() ?? '0');
    const now = BigInt(Math.floor(Date.now() / 1000));
    const startedAt = BigInt(daoUser.nowStakeTime ?? 0);

    if (staked === 0n || now <= startedAt) return '0';

    return ((staked * (now - startedAt)) / POINTS_YEAR_SECONDS).toString();
  }

  /**
   * DaoStaking.getVotingPower returns stakedAmount[user] verbatim, so today this is
   * an alias of platformTokenStakedAmount. Exposed as its own field because it is
   * the value governance actually reads, and the contract may stop making it a
   * straight alias.
   */
  private votingPower(daoUser: IDaoUserEntity): string {
    return daoUser.platformTokenStakedAmount?.toString() ?? '0';
  }

  private mapPlatformTokenTransfer(transfer: IPlatformTokenTransferEntity) {
    return {
      id: transfer._id.toString(),
      from: transfer.from,
      to: transfer.to,
      tokenAddress: transfer.tokenAddress,
      amount: transfer.amount?.toString() ?? '0',
      chainId: transfer.chainId,
      transactionHash: transfer.transactionHash,
      logIndex: transfer.logIndex,
      blockNumber: transfer.blockNumber,
      createdAt: transfer.createdAt,
      updatedAt: transfer.updatedAt,
    };
  }

  private mapStakingHistory(history: IStakingHistoryEntity) {
    return {
      id: history._id.toString(),
      staker: history.staker,
      type: history.type,
      amount: history.amount?.toString() ?? '0',
      newVotingPower: history.newVotingPower?.toString() ?? '0',
      chainId: history.chainId,
      transactionHash: history.transactionHash,
      logIndex: history.logIndex,
      blockNumber: history.blockNumber,
      createdAt: history.createdAt,
      updatedAt: history.updatedAt,
    };
  }

  private mapProposal(proposal: IProposalEntity) {
    return {
      id: proposal._id.toString(),
      proposalId: proposal.proposalId,
      proposer: proposal.proposer,
      target: proposal.target,
      data: proposal.data,
      description: proposal.description,
      creationTime: proposal.creationTime,
      endTime: proposal.endTime,
      executed: proposal.executed,
      cancelled: proposal.cancelled,
      chainId: proposal.chainId,
      transactionHash: proposal.transactionHash,
      logIndex: proposal.logIndex,
      blockNumber: proposal.blockNumber,
      createdAt: proposal.createdAt,
      updatedAt: proposal.updatedAt,
    };
  }

  private mapProposalVote(vote: IProposalVoteEntity) {
    return {
      id: vote._id.toString(),
      proposalId: vote.proposalId,
      voter: vote.voter,
      support: vote.support,
      weight: vote.weight?.toString() ?? '0',
      reason: vote.reason,
      chainId: vote.chainId,
      transactionHash: vote.transactionHash,
      logIndex: vote.logIndex,
      blockNumber: vote.blockNumber,
      createdAt: vote.createdAt,
      updatedAt: vote.updatedAt,
    };
  }

  private mapTimelockTask(task: ITimelockTaskEntity) {
    return {
      id: task._id.toString(),
      target: task.target,
      data: task.data,
      eta: task.eta,
      executed: task.executed,
      cancelled: task.cancelled,
      chainId: task.chainId,
      creationTx: task.creationTx,
      creationBlockNumber: task.creationBlockNumber,
      creationLogIndex: task.creationLogIndex,
      executeTx: task.executeTx ?? undefined,
      executeBlockNumber: task.executeBlockNumber ?? undefined,
      executeLogIndex: task.executeLogIndex ?? undefined,
      cancelledTx: task.cancelledTx ?? undefined,
      cancelledBlockNumber: task.cancelledBlockNumber ?? undefined,
      cancelledLogIndex: task.cancelledLogIndex ?? undefined,
      createdAt: task.createdAt,
      updatedAt: task.updatedAt,
    };
  }

  private mapTreasuryWithdrawal(withdrawal: ITreasuryWithdrawalHistoryEntity) {
    return {
      id: withdrawal._id.toString(),
      to: withdrawal.to,
      token: withdrawal.token,
      isNative: String(withdrawal.token ?? '').toLowerCase() === ZERO_ADDRESS,
      amount: withdrawal.amount?.toString() ?? '0',
      chainId: withdrawal.chainId,
      transactionHash: withdrawal.transactionHash,
      logIndex: withdrawal.logIndex,
      blockNumber: withdrawal.blockNumber,
      createdAt: withdrawal.createdAt,
      updatedAt: withdrawal.updatedAt,
    };
  }

  private mapTreasuryRewardsRound(round: ITreasuryRewardsRoundEntity) {
    return {
      id: round._id.toString(),
      roundId: round.roundId,
      token: round.token,
      totalTokenAmount: round.totalTokenAmount?.toString() ?? '0',
      totalPointsAmount: round.totalPointsAmount?.toString() ?? '0',
      burnedPointsAmount: round.burnedPointsAmount?.toString() ?? '0',
      deadline: round.deadline,
      isStoped: round.isStoped,
      chainId: round.chainId,
      transactionHash: round.transactionHash,
      logIndex: round.logIndex,
      blockNumber: round.blockNumber,
      createdAt: round.createdAt,
      updatedAt: round.updatedAt,
    };
  }

  private mapTreasuryRewardsRoundClaim(claim: ITreasuryRewardsRoundClaimEntity) {
    return {
      id: claim._id.toString(),
      roundId: claim.roundId,
      user: claim.user,
      token: claim.token,
      burned: claim.burned?.toString() ?? '0',
      paid: claim.paid?.toString() ?? '0',
      chainId: claim.chainId,
      transactionHash: claim.transactionHash,
      logIndex: claim.logIndex,
      blockNumber: claim.blockNumber,
      createdAt: claim.createdAt,
      updatedAt: claim.updatedAt,
    };
  }

  // Read methods
  @TraceDecorator()
  @MetricsDecorator()
  @LogDecorator({
    args: (a) => ({ limit: a[0].limit, offset: a[0].offset }),
  })
  async getDaoUsers(params: {
    filter?: Record<string, any>;
    sort?: { [key: string]: SortOrder };
    limit?: number;
    offset?: number;
  }) {
    const users = await this.daoUserRepository.findAll(
      params.filter,
      params.sort,
      params.limit,
      params.offset,
    );

    return users.map((user) => this.mapDaoUser(user));
  }

  @TraceDecorator()
  @MetricsDecorator()
  @LogDecorator({
    args: (a) => ({ limit: a[0].limit, offset: a[0].offset }),
  })
  async getPlatformTokenTransfers(params: {
    filter?: Record<string, any>;
    sort?: { [key: string]: SortOrder };
    limit?: number;
    offset?: number;
  }) {
    const transfers = await this.platformTokenTransferRepository.findAll(
      params.filter,
      params.sort,
      params.limit,
      params.offset,
    );

    return transfers.map((transfer) => this.mapPlatformTokenTransfer(transfer));
  }

  @TraceDecorator()
  @MetricsDecorator()
  @LogDecorator({
    args: (a) => ({ limit: a[0].limit, offset: a[0].offset }),
  })
  async getStakingHistory(params: {
    filter?: Record<string, any>;
    sort?: { [key: string]: SortOrder };
    limit?: number;
    offset?: number;
  }) {
    const history = await this.stakingHistoryRepository.findAll(
      params.filter,
      params.sort,
      params.limit,
      params.offset,
    );

    return history.map((operation) => this.mapStakingHistory(operation));
  }

  @TraceDecorator()
  @MetricsDecorator()
  @LogDecorator({
    args: (a) => ({ limit: a[0].limit, offset: a[0].offset }),
  })
  async getProposals(params: {
    filter?: Record<string, any>;
    sort?: { [key: string]: SortOrder };
    limit?: number;
    offset?: number;
  }) {
    const proposals = await this.proposalRepository.findAll(
      params.filter,
      params.sort,
      params.limit,
      params.offset,
    );

    return proposals.map((proposal) => this.mapProposal(proposal));
  }

  @TraceDecorator()
  @MetricsDecorator()
  @LogDecorator({
    args: (a) => ({ limit: a[0].limit, offset: a[0].offset }),
  })
  async getProposalVotes(params: {
    filter?: Record<string, any>;
    sort?: { [key: string]: SortOrder };
    limit?: number;
    offset?: number;
  }) {
    const votes = await this.proposalVoteRepository.findAll(
      params.filter,
      params.sort,
      params.limit,
      params.offset,
    );

    return votes.map((vote) => this.mapProposalVote(vote));
  }

  @TraceDecorator()
  @MetricsDecorator()
  @LogDecorator({
    args: (a) => ({ limit: a[0].limit, offset: a[0].offset }),
  })
  async getTimelockTasks(params: {
    filter?: Record<string, any>;
    sort?: { [key: string]: SortOrder };
    limit?: number;
    offset?: number;
  }) {
    const tasks = await this.timelockTaskRepository.findAll(
      params.filter,
      params.sort,
      params.limit,
      params.offset,
    );

    return tasks.map((task) => this.mapTimelockTask(task));
  }

  @TraceDecorator()
  @MetricsDecorator()
  @LogDecorator({
    args: (a) => ({ limit: a[0].limit, offset: a[0].offset }),
  })
  async getTreasuryWithdrawals(params: {
    filter?: Record<string, any>;
    sort?: { [key: string]: SortOrder };
    limit?: number;
    offset?: number;
  }) {
    const withdrawals = await this.treasuryWithdrawalHistoryRepository.findAll(
      params.filter,
      params.sort,
      params.limit,
      params.offset,
    );

    return withdrawals.map((withdrawal) => this.mapTreasuryWithdrawal(withdrawal));
  }

  @TraceDecorator()
  @MetricsDecorator()
  @LogDecorator({
    args: (a) => ({ limit: a[0].limit, offset: a[0].offset }),
  })
  async getTreasuryRewardsRounds(params: {
    filter?: Record<string, any>;
    sort?: { [key: string]: SortOrder };
    limit?: number;
    offset?: number;
  }) {
    const rounds = await this.treasuryRewardsRoundRepository.findAll(
      params.filter,
      params.sort,
      params.limit,
      params.offset,
    );

    return rounds.map((round) => this.mapTreasuryRewardsRound(round));
  }

  @TraceDecorator()
  @MetricsDecorator()
  @LogDecorator({
    args: (a) => ({ limit: a[0].limit, offset: a[0].offset }),
  })
  async getTreasuryRewardsRoundClaims(params: {
    filter?: Record<string, any>;
    sort?: { [key: string]: SortOrder };
    limit?: number;
    offset?: number;
  }) {
    const claims = await this.treasuryRewardsRoundClaimRepository.findAll(
      params.filter,
      params.sort,
      params.limit,
      params.offset,
    );

    return claims.map((claim) => this.mapTreasuryRewardsRoundClaim(claim));
  }
}
