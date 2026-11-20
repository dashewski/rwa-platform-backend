/**
 * Unit tests for DaoService.
 *
 * Scope: the service layer only. Repositories are replaced with in-memory
 * fakes (tests/fakes/repositories.fake.ts), so these tests need no database,
 * no broker and no network. Run with `bun test` from services/dao.
 */
import { beforeEach, describe, expect, mock, test } from 'bun:test';
import mongoose from 'mongoose';
import { DaoService } from '../src/services/dao.service';
import type { DaoUserRepository } from '../src/repositories/daoUser.repository';
import type { PlatformTokenTransferRepository } from '../src/repositories/platformTokenTransfer.repository';
import type { StakingHistoryRepository } from '../src/repositories/stakingHistory.repository';
import type { ProposalRepository } from '../src/repositories/proposal.repository';
import type { ProposalVoteRepository } from '../src/repositories/proposalVote.repository';
import type { TimelockTaskRepository } from '../src/repositories/timelockTask.repository';
import type { TreasuryWithdrawalHistoryRepository } from '../src/repositories/treasuryWithdrawalHistory.repository';
import type { TreasuryRewardsRoundRepository } from '../src/repositories/treasuryRewardsRound.repository';
import type { TreasuryRewardsRoundClaimRepository } from '../src/repositories/treasuryRewardsRoundClaim.repository';
import {
  createFakeDaoUserRepository,
  createFakePlatformTokenTransferRepository,
  createFakeStakingHistoryRepository,
  createFakeProposalRepository,
  createFakeProposalVoteRepository,
  createFakeTimelockTaskRepository,
  createFakeTreasuryWithdrawalHistoryRepository,
  createFakeTreasuryRewardsRoundRepository,
  createFakeTreasuryRewardsRoundClaimRepository,
  type FakeDaoUserRepository,
  type FakePlatformTokenTransferRepository,
  type FakeStakingHistoryRepository,
  type FakeProposalRepository,
  type FakeProposalVoteRepository,
  type FakeTimelockTaskRepository,
  type FakeTreasuryWithdrawalHistoryRepository,
  type FakeTreasuryRewardsRoundRepository,
  type FakeTreasuryRewardsRoundClaimRepository,
} from './fakes/repositories.fake';

const CHAIN_ID = '97';
const ZERO_ADDRESS = '0x0000000000000000000000000000000000000000';

const TOKEN = '0xToken';
const STAKING = '0xStaking';
const GOVERNANCE = '0xGovernance';
const TIMELOCK = '0xTimelock';
const TREASURY = '0xTreasury';

const USER_A = '0xAlice';
const USER_B = '0xBob';

describe('DaoService (unit, fake repositories)', () => {
  let users: FakeDaoUserRepository;
  let transfers: FakePlatformTokenTransferRepository;
  let stakingHistory: FakeStakingHistoryRepository;
  let proposals: FakeProposalRepository;
  let votes: FakeProposalVoteRepository;
  let timelockTasks: FakeTimelockTaskRepository;
  let treasuryWithdrawals: FakeTreasuryWithdrawalHistoryRepository;
  let rounds: FakeTreasuryRewardsRoundRepository;
  let claims: FakeTreasuryRewardsRoundClaimRepository;
  let service: DaoService;
  let commitInbox: ReturnType<typeof mock<() => Promise<void>>>;

  beforeEach(() => {
    users = createFakeDaoUserRepository();
    transfers = createFakePlatformTokenTransferRepository();
    stakingHistory = createFakeStakingHistoryRepository();
    proposals = createFakeProposalRepository();
    votes = createFakeProposalVoteRepository();
    timelockTasks = createFakeTimelockTaskRepository();
    treasuryWithdrawals = createFakeTreasuryWithdrawalHistoryRepository();
    rounds = createFakeTreasuryRewardsRoundRepository();
    claims = createFakeTreasuryRewardsRoundClaimRepository();
    commitInbox = mock(async (): Promise<void> => undefined);

    // The service writes its rows and the inbox marker in one transaction.
    (mongoose.connection as unknown as { transaction: unknown }).transaction = async <T>(
      fn: () => Promise<T>,
    ): Promise<T> => fn();

    service = new DaoService(
      users as unknown as DaoUserRepository,
      transfers as unknown as PlatformTokenTransferRepository,
      stakingHistory as unknown as StakingHistoryRepository,
      proposals as unknown as ProposalRepository,
      votes as unknown as ProposalVoteRepository,
      timelockTasks as unknown as TimelockTaskRepository,
      treasuryWithdrawals as unknown as TreasuryWithdrawalHistoryRepository,
      rounds as unknown as TreasuryRewardsRoundRepository,
      claims as unknown as TreasuryRewardsRoundClaimRepository,
    );
  });

  /* ------------------------------------------------ PlatformToken_Transfer */

  describe('PlatformToken_Transfer', () => {
    const transferEvent = (from: string, to: string, amount = '100') => ({
      name: 'PlatformToken_Transfer',
      address: TOKEN,
      chainId: CHAIN_ID,
      transactionHash: '0xtx1',
      logIndex: 0,
      blockNumber: 100,
      timestamp: 1_700_000_000,
      data: { emittedFrom: TOKEN, from, to, amount },
    });

    test('records the transfer and credits the recipient', async () => {
      await service.processPlatformTokenTransfer(transferEvent(USER_A, USER_B), commitInbox);

      expect(transfers.store.size).toBe(1);
      const stored = Array.from(transfers.store.values())[0];
      expect(stored).toMatchObject({
        from: USER_A,
        to: USER_B,
        tokenAddress: TOKEN,
        amount: '100',
        chainId: CHAIN_ID,
        transactionHash: '0xtx1',
        logIndex: 0,
        blockNumber: 100,
      });

      expect(users.store.get(`${CHAIN_ID}:${USER_A}`)!.platformTokenBalance).toBe('-100');
      expect(users.store.get(`${CHAIN_ID}:${USER_B}`)!.platformTokenBalance).toBe('100');
      expect(commitInbox).toHaveBeenCalledTimes(1);
    });

    test('a mint credits the holder and never touches the zero address', async () => {
      await service.processPlatformTokenTransfer(transferEvent(ZERO_ADDRESS, USER_A, '500'), commitInbox);

      expect(users.store.has(`${CHAIN_ID}:${ZERO_ADDRESS}`)).toBe(false);
      expect(users.store.get(`${CHAIN_ID}:${USER_A}`)!.platformTokenBalance).toBe('500');
    });

    test('balances accumulate over several transfers', async () => {
      await service.processPlatformTokenTransfer(transferEvent(ZERO_ADDRESS, USER_A, '500'), commitInbox);
      await service.processPlatformTokenTransfer(transferEvent(USER_A, USER_B, '200'), commitInbox);

      expect(users.store.get(`${CHAIN_ID}:${USER_A}`)!.platformTokenBalance).toBe('300');
      expect(users.store.get(`${CHAIN_ID}:${USER_B}`)!.platformTokenBalance).toBe('200');
    });
  });

  /* ------------------------------------------------------- staking events */

  describe('DaoStaking_TokensStaked / TokensUnstaked', () => {
    const stakeEvent = (amount: string, newVotingPower: string, newAccruedPoints = '0') => ({
      name: 'DaoStaking_TokensStaked',
      address: STAKING,
      chainId: CHAIN_ID,
      transactionHash: '0xtx2',
      logIndex: 1,
      blockNumber: 101,
      timestamp: 1_700_000_100,
      data: { emittedFrom: STAKING, staker: USER_A, amount, newVotingPower, newAccruedPoints },
    });

    const unstakeEvent = (amount: string, newVotingPower: string, newAccruedPoints = '0') => ({
      name: 'DaoStaking_TokensUnstaked',
      address: STAKING,
      chainId: CHAIN_ID,
      transactionHash: '0xtx3',
      logIndex: 2,
      blockNumber: 102,
      timestamp: 1_700_000_200,
      data: { emittedFrom: STAKING, staker: USER_A, amount, newVotingPower, newAccruedPoints },
    });

    test('a stake writes history with type stake and mirrors the absolute amount', async () => {
      await service.processTokensStaked(stakeEvent('400', '400'), commitInbox);

      const history = Array.from(stakingHistory.store.values());
      expect(history).toHaveLength(1);
      expect(history[0]).toMatchObject({
        staker: USER_A,
        type: 'stake',
        amount: '400',
        newVotingPower: '400',
        chainId: CHAIN_ID,
      });

      expect(users.store.get(`${CHAIN_ID}:${USER_A}`)!.platformTokenStakedAmount).toBe('400');
      expect(commitInbox).toHaveBeenCalledTimes(1);
    });

    test('an unstake writes history with type unstake and mirrors the remaining amount', async () => {
      await service.processTokensStaked(stakeEvent('400', '400'), commitInbox);
      await service.processTokensUnstaked(unstakeEvent('150', '250'), commitInbox);

      const history = Array.from(stakingHistory.store.values());
      expect(history).toHaveLength(2);
      expect(history[1]).toMatchObject({
        type: 'unstake',
        amount: '150',
        newVotingPower: '250',
      });

      expect(users.store.get(`${CHAIN_ID}:${USER_A}`)!.platformTokenStakedAmount).toBe('250');
    });

    test('a full unstake mirrors zero, not a delta', async () => {
      await service.processTokensStaked(stakeEvent('400', '400'), commitInbox);
      await service.processTokensUnstaked(unstakeEvent('400', '0'), commitInbox);

      expect(users.store.get(`${CHAIN_ID}:${USER_A}`)!.platformTokenStakedAmount).toBe('0');
    });

    test('history keeps the operation amount separate from the post-state amount', async () => {
      await service.processTokensStaked(stakeEvent('100', '100'), commitInbox);
      await service.processTokensStaked(
        { ...stakeEvent('50', '150'), transactionHash: '0xtx9', logIndex: 9 },
        commitInbox,
      );

      const history = Array.from(stakingHistory.store.values()).sort((a, b) => a.logIndex - b.logIndex);
      expect(history.map((row) => [row.amount, row.newVotingPower])).toEqual([
        ['100', '100'],
        ['50', '150'],
      ]);
    });

    test('a second stake writes the accrued points the event carries, not a recomputed value', async () => {
      // The contract closes the period itself and emits the resulting
      // accruedPoints[user]; the backend only mirrors it.
      await service.processTokensStaked(stakeEvent('400', '400', '0'), commitInbox);

      const oneYearLater = 1_700_000_100 + 365 * 24 * 60 * 60;
      await service.processTokensStaked(
        {
          ...stakeEvent('100', '500', '400'),
          transactionHash: '0xtx10',
          logIndex: 10,
          timestamp: oneYearLater,
        },
        commitInbox,
      );

      const user = users.store.get(`${CHAIN_ID}:${USER_A}`)!;
      expect(user.accruedPoints).toBe('400');
      expect(user.nowStakeTime).toBe(oneYearLater);
      expect(user.platformTokenStakedAmount).toBe('500');
    });

    test('an unstake mirrors the accrued points from the event, not the withdrawn amount', async () => {
      await service.processTokensStaked(stakeEvent('400', '400', '0'), commitInbox);

      const halfYearLater = 1_700_000_100 + (365 * 24 * 60 * 60) / 2;
      await service.processTokensUnstaked(
        {
          ...unstakeEvent('150', '250', '200'),
          timestamp: halfYearLater,
        },
        commitInbox,
      );

      // Half a year on 400 staked = 200 points, even though only 150 was withdrawn.
      const user = users.store.get(`${CHAIN_ID}:${USER_A}`)!;
      expect(user.accruedPoints).toBe('200');
      expect(user.nowStakeTime).toBe(halfYearLater);
      expect(user.platformTokenStakedAmount).toBe('250');
    });

    test('a redelivered stake cannot double-count the period', async () => {
      await service.processTokensStaked(stakeEvent('400', '400', '0'), commitInbox);
      await service.processTokensStaked(stakeEvent('400', '400', '400'), commitInbox);
      await service.processTokensStaked(stakeEvent('400', '400', '400'), commitInbox);

      const user = users.store.get(`${CHAIN_ID}:${USER_A}`)!;
      expect(user.accruedPoints).toBe('400');
    });

    test('the very first stake opens the period instead of accruing from zero time', async () => {
      await service.processTokensStaked(stakeEvent('400', '400', '0'), commitInbox);

      const user = users.store.get(`${CHAIN_ID}:${USER_A}`)!;
      expect(user.accruedPoints).toBe('0');
      expect(user.nowStakeTime).toBe(1_700_000_100);
    });

    test('a claim adds its burned points to the wallet total', async () => {
      await service.processTokensStaked(stakeEvent('400', '400'), commitInbox);

      const claim = (burned: string, transactionHash: string, logIndex: number) => ({
        name: 'Treasury_RoundClaimed',
        address: TREASURY,
        chainId: CHAIN_ID,
        transactionHash,
        logIndex,
        blockNumber: 200,
        timestamp: 1_700_000_500,
        data: {
          emittedFrom: TREASURY,
          roundId: '1',
          user: USER_A,
          token: TOKEN,
          burned,
          paid: burned,
        },
      });

      await service.processRoundOpened(
        {
          name: 'Treasury_RoundOpened',
          address: TREASURY,
          chainId: CHAIN_ID,
          transactionHash: '0xopen',
          logIndex: 0,
          blockNumber: 199,
          timestamp: 1_700_000_400,
          data: {
            emittedFrom: TREASURY,
            roundId: '1',
            token: TOKEN,
            totalTokenAmount: '10000',
            totalPointsAmount: '10000',
            deadline: '1800000000',
          },
        },
        commitInbox,
      );

      await service.processRoundClaimed(claim('100', '0xc1', 1), commitInbox);
      await service.processRoundClaimed(claim('50', '0xc2', 2), commitInbox);

      expect(users.store.get(`${CHAIN_ID}:${USER_A}`)!.burnedPoints).toBe('150');
    });
  });

  /* ------------------------------------------------------- DaoStaking_TokensLocked */

  describe('DaoStaking_TokensLocked', () => {
    test('stores the unlock timestamp on the user', async () => {
      await service.processTokensLocked(
        {
          name: 'DaoStaking_TokensLocked',
          address: STAKING,
          chainId: CHAIN_ID,
          transactionHash: '0xtx4',
          logIndex: 3,
          blockNumber: 103,
          timestamp: 1_700_000_300,
          data: { emittedFrom: STAKING, user: USER_A, unlockTimestamp: '1700086400' },
        },
        commitInbox,
      );

      expect(users.store.get(`${CHAIN_ID}:${USER_A}`)!.stakingLockTimestamp).toBe(1_700_086_400);
    });

    test('a later lock replaces the earlier one', async () => {
      const locked = (unlockTimestamp: string, transactionHash: string, logIndex: number) => ({
        name: 'DaoStaking_TokensLocked',
        address: STAKING,
        chainId: CHAIN_ID,
        transactionHash,
        logIndex,
        blockNumber: 103,
        timestamp: 1_700_000_300,
        data: { emittedFrom: STAKING, user: USER_A, unlockTimestamp },
      });

      await service.processTokensLocked(locked('1700086400', '0xtxA', 1), commitInbox);
      await service.processTokensLocked(locked('1700172800', '0xtxB', 2), commitInbox);

      expect(users.store.get(`${CHAIN_ID}:${USER_A}`)!.stakingLockTimestamp).toBe(1_700_172_800);
    });
  });

  /* ------------------------------------------------------------ governance */

  describe('Governance_ProposalCreated', () => {
    const proposalEvent = {
      name: 'Governance_ProposalCreated',
      address: GOVERNANCE,
      chainId: CHAIN_ID,
      transactionHash: '0xtx5',
      logIndex: 4,
      blockNumber: 104,
      timestamp: 1_700_000_400,
      data: {
        emittedFrom: GOVERNANCE,
        proposalId: '7',
        proposer: USER_A,
        target: TREASURY,
        data: '0xdeadbeef',
        description: 'Raise the staking cap',
        creationTime: '1700000400',
        endTime: '1700086800',
      },
    };

    test('creates a proposal with both flags off', async () => {
      await service.processProposalCreated(proposalEvent, commitInbox);

      const stored = proposals.store.get(Array.from(proposals.store.keys())[0])!;
      expect(stored).toMatchObject({
        proposalId: '7',
        proposer: USER_A,
        target: TREASURY,
        description: 'Raise the staking cap',
        creationTime: 1_700_000_400,
        endTime: 1_700_086_800,
        executed: false,
        cancelled: false,
        chainId: CHAIN_ID,
      });
      expect(commitInbox).toHaveBeenCalledTimes(1);
    });

    test('numbers from the event are converted to numbers, not kept as strings', async () => {
      await service.processProposalCreated(proposalEvent, commitInbox);

      const stored = proposals.store.get(Array.from(proposals.store.keys())[0])!;
      expect(typeof stored.creationTime).toBe('number');
      expect(typeof stored.endTime).toBe('number');
    });
  });

  describe('Governance_VoteCast', () => {
    test('records the vote with its weight as a string', async () => {
      await service.processVoteCast(
        {
          name: 'Governance_VoteCast',
          address: GOVERNANCE,
          chainId: CHAIN_ID,
          transactionHash: '0xtx6',
          logIndex: 5,
          blockNumber: 105,
          timestamp: 1_700_000_500,
          data: {
            emittedFrom: GOVERNANCE,
            proposalId: '7',
            voter: USER_B,
            support: true,
            weight: '123456789',
            reason: 'looks good',
          },
        },
        commitInbox,
      );

      const vote = Array.from(votes.store.values())[0];
      expect(vote).toMatchObject({
        proposalId: '7',
        voter: USER_B,
        support: true,
        weight: '123456789',
        reason: 'looks good',
        chainId: CHAIN_ID,
      });
    });
  });

  describe('Governance_ProposalExecuted / Cancelled', () => {
    const created = {
      name: 'Governance_ProposalCreated',
      address: GOVERNANCE,
      chainId: CHAIN_ID,
      transactionHash: '0xtx5',
      logIndex: 4,
      blockNumber: 104,
      timestamp: 1_700_000_400,
      data: {
        emittedFrom: GOVERNANCE,
        proposalId: '7',
        proposer: USER_A,
        target: TREASURY,
        data: '0xdeadbeef',
        description: 'Raise the staking cap',
        creationTime: '1700000400',
        endTime: '1700086800',
      },
    };

    const executedEvent = {
      name: 'Governance_ProposalExecuted',
      address: GOVERNANCE,
      chainId: CHAIN_ID,
      transactionHash: '0xtx7',
      logIndex: 6,
      blockNumber: 106,
      timestamp: 1_700_000_600,
      data: { emittedFrom: GOVERNANCE, proposalId: '7', executor: GOVERNANCE },
    };

    const cancelledEvent = {
      ...executedEvent,
      name: 'Governance_ProposalCancelled',
      data: { emittedFrom: GOVERNANCE, proposalId: '7', canceller: USER_A },
    };

    test('executed flips the flag without touching cancelled', async () => {
      await service.processProposalCreated(created, commitInbox);
      await service.processProposalExecuted(executedEvent, commitInbox);

      const stored = proposals.store.get(Array.from(proposals.store.keys())[0])!;
      expect(stored.executed).toBe(true);
      expect(stored.cancelled).toBe(false);
    });

    test('cancelled flips the flag without touching executed', async () => {
      await service.processProposalCreated(created, commitInbox);
      await service.processProposalCancelled(cancelledEvent, commitInbox);

      const stored = proposals.store.get(Array.from(proposals.store.keys())[0])!;
      expect(stored.cancelled).toBe(true);
      expect(stored.executed).toBe(false);
    });

    test('a status event for an unknown proposal does not throw', async () => {
      await expect(
        service.processProposalExecuted(executedEvent, commitInbox),
      ).resolves.toBeUndefined();

      expect(commitInbox).toHaveBeenCalledTimes(1);
    });
  });

  /* -------------------------------------------------------------- timelock */

  describe('Timelock events', () => {
    const queuedEvent = {
      name: 'Timelock_TransactionQueued',
      address: TIMELOCK,
      chainId: CHAIN_ID,
      transactionHash: '0xtx8',
      logIndex: 7,
      blockNumber: 107,
      timestamp: 1_700_000_700,
      data: {
        emittedFrom: TIMELOCK,
        txHash: '0xcontracthash',
        target: TREASURY,
        data: '0xfeedface',
        eta: '1700600000',
      },
    };

    const executedEvent = {
      ...queuedEvent,
      name: 'Timelock_TransactionExecuted',
      transactionHash: '0xtx9',
      logIndex: 8,
      blockNumber: 108,
    };

    const cancelledEvent = {
      ...queuedEvent,
      name: 'Timelock_TransactionCancelled',
      transactionHash: '0xtxA',
      logIndex: 9,
      blockNumber: 109,
    };

    test('a queued task stores creation coordinates and drops the contract txHash', async () => {
      await service.processTransactionQueued(queuedEvent, commitInbox);

      const task = Array.from(timelockTasks.store.values())[0];
      expect(task).toMatchObject({
        target: TREASURY,
        data: '0xfeedface',
        eta: 1_700_600_000,
        executed: false,
        cancelled: false,
        chainId: CHAIN_ID,
        creationTx: '0xtx8',
        creationBlockNumber: 107,
        creationLogIndex: 7,
      });
      expect((task as unknown as Record<string, unknown>).txHash).toBeUndefined();
    });

    test('execution fills only the execute group', async () => {
      await service.processTransactionQueued(queuedEvent, commitInbox);
      await service.processTransactionExecuted(executedEvent, commitInbox);

      const task = Array.from(timelockTasks.store.values())[0];
      expect(task.executed).toBe(true);
      expect(task.cancelled).toBe(false);
      expect(task.executeTx).toBe('0xtx9');
      expect(task.executeBlockNumber).toBe(108);
      expect(task.executeLogIndex).toBe(8);
      expect(task.cancelledTx).toBeUndefined();
      expect(task.creationTx).toBe('0xtx8');
    });

    test('cancellation fills only the cancelled group', async () => {
      await service.processTransactionQueued(queuedEvent, commitInbox);
      await service.processTransactionCancelled(cancelledEvent, commitInbox);

      const task = Array.from(timelockTasks.store.values())[0];
      expect(task.cancelled).toBe(true);
      expect(task.executed).toBe(false);
      expect(task.cancelledTx).toBe('0xtxA');
      expect(task.cancelledBlockNumber).toBe(109);
      expect(task.cancelledLogIndex).toBe(9);
      expect(task.executeTx).toBeUndefined();
    });

    test('execution is matched by target + data + eta, not by the event hash', async () => {
      await service.processTransactionQueued(queuedEvent, commitInbox);

      // Другая транзакция, но те же target/data/eta — задача та же.
      await service.processTransactionExecuted(
        { ...executedEvent, transactionHash: '0xOTHER' },
        commitInbox,
      );

      expect(timelockTasks.store.size).toBe(1);
      const task = Array.from(timelockTasks.store.values())[0];
      expect(task.executed).toBe(true);
      expect(task.executeTx).toBe('0xOTHER');
    });
  });

  /* -------------------------------------------------------------- treasury */

  describe('Treasury_Withdrawal', () => {
    test('records the withdrawal and keeps the zero token address for ETH', async () => {
      await service.processTreasuryWithdrawal(
        {
          name: 'Treasury_Withdrawal',
          address: TREASURY,
          chainId: CHAIN_ID,
          transactionHash: '0xtxB',
          logIndex: 10,
          blockNumber: 110,
          timestamp: 1_700_000_800,
          data: { emittedFrom: TREASURY, to: USER_A, token: ZERO_ADDRESS, amount: '1000' },
        },
        commitInbox,
      );

      const withdrawal = Array.from(treasuryWithdrawals.store.values())[0];
      expect(withdrawal).toMatchObject({
        to: USER_A,
        token: ZERO_ADDRESS,
        amount: '1000',
        chainId: CHAIN_ID,
      });
    });

    test('the mapper marks the zero token as native', async () => {
      await service.processTreasuryWithdrawal(
        {
          name: 'Treasury_Withdrawal',
          address: TREASURY,
          chainId: CHAIN_ID,
          transactionHash: '0xtxC',
          logIndex: 11,
          blockNumber: 111,
          timestamp: 1_700_000_900,
          data: { emittedFrom: TREASURY, to: USER_A, token: ZERO_ADDRESS, amount: '1' },
        },
        commitInbox,
      );

      const [mapped] = await service.getTreasuryWithdrawals({});
      expect(mapped.isNative).toBe(true);
    });
  });

  describe('Treasury_RoundOpened', () => {
    const roundEvent = {
      name: 'Treasury_RoundOpened',
      address: TREASURY,
      chainId: CHAIN_ID,
      transactionHash: '0xtxD',
      logIndex: 12,
      blockNumber: 112,
      timestamp: 1_700_001_000,
      data: {
        emittedFrom: TREASURY,
        roundId: '1',
        token: TOKEN,
        totalTokenAmount: '5000',
        totalPointsAmount: '10000',
        deadline: '1700604800',
      },
    };

    test('creates a round with zero progress and not stopped', async () => {
      await service.processRoundOpened(roundEvent, commitInbox);

      const round = Array.from(rounds.store.values())[0];
      expect(round).toMatchObject({
        roundId: '1',
        token: TOKEN,
        totalTokenAmount: '5000',
        totalPointsAmount: '10000',
        burnedPointsAmount: '0',
        deadline: 1_700_604_800,
        isStoped: false,
        chainId: CHAIN_ID,
      });
    });

    test('deadline is converted to a number', async () => {
      await service.processRoundOpened(roundEvent, commitInbox);

      const round = Array.from(rounds.store.values())[0];
      expect(typeof round.deadline).toBe('number');
    });
  });

  describe('Treasury_RoundClaimed', () => {
    const roundEvent = {
      name: 'Treasury_RoundOpened',
      address: TREASURY,
      chainId: CHAIN_ID,
      transactionHash: '0xtxD',
      logIndex: 12,
      blockNumber: 112,
      timestamp: 1_700_001_000,
      data: {
        emittedFrom: TREASURY,
        roundId: '1',
        token: TOKEN,
        totalTokenAmount: '5000',
        totalPointsAmount: '10000',
        deadline: '1700604800',
      },
    };

    const claimEvent = (burned: string, paid: string, transactionHash: string, logIndex: number) => ({
      name: 'Treasury_RoundClaimed',
      address: TREASURY,
      chainId: CHAIN_ID,
      transactionHash,
      logIndex,
      blockNumber: 113,
      timestamp: 1_700_001_100,
      data: { emittedFrom: TREASURY, roundId: '1', user: USER_A, token: TOKEN, burned, paid },
    });

    test('records the claim and grows the round counter', async () => {
      await service.processRoundOpened(roundEvent, commitInbox);
      await service.processRoundClaimed(claimEvent('100', '50', '0xtxE', 13), commitInbox);

      const claim = Array.from(claims.store.values())[0];
      expect(claim).toMatchObject({ roundId: '1', user: USER_A, burned: '100', paid: '50', token: TOKEN });

      const round = Array.from(rounds.store.values())[0];
      expect(round.burnedPointsAmount).toBe('100');
    });

    test('several claims accumulate on the round counter', async () => {
      await service.processRoundOpened(roundEvent, commitInbox);
      await service.processRoundClaimed(claimEvent('100', '50', '0xtxE', 13), commitInbox);
      await service.processRoundClaimed(claimEvent('250', '125', '0xtxF', 14), commitInbox);

      expect(claims.store.size).toBe(2);
      const round = Array.from(rounds.store.values())[0];
      expect(round.burnedPointsAmount).toBe('350');
    });
  });

  describe('Treasury_RoundStopped', () => {
    test('flips the stopped flag and leaves the counters alone', async () => {
      await service.processRoundOpened(
        {
          name: 'Treasury_RoundOpened',
          address: TREASURY,
          chainId: CHAIN_ID,
          transactionHash: '0xtxD',
          logIndex: 12,
          blockNumber: 112,
          timestamp: 1_700_001_000,
          data: {
            emittedFrom: TREASURY,
            roundId: '1',
            token: TOKEN,
            totalTokenAmount: '5000',
            totalPointsAmount: '10000',
            deadline: '1700604800',
          },
        },
        commitInbox,
      );

      await service.processRoundStopped(
        {
          name: 'Treasury_RoundStopped',
          address: TREASURY,
          chainId: CHAIN_ID,
          transactionHash: '0xtxG',
          logIndex: 15,
          blockNumber: 115,
          timestamp: 1_700_001_200,
          data: {
            emittedFrom: TREASURY,
            roundId: '1',
            burnedPointsAmount: '100',
            burnedTokenAmount: '50',
            stoppedAt: '1700001300',
          },
        },
        commitInbox,
      );

      const round = Array.from(rounds.store.values())[0];
      expect(round.isStoped).toBe(true);
      expect(round.burnedPointsAmount).toBe('0');
      expect(round.totalPointsAmount).toBe('10000');
    });
  });

  /* ------------------------------------------------------------ reading out */

  describe('read APIs', () => {
    test('serializes Decimal128-like amounts as strings', async () => {
      await service.processRoundOpened(
        {
          name: 'Treasury_RoundOpened',
          address: TREASURY,
          chainId: CHAIN_ID,
          transactionHash: '0xtxD',
          logIndex: 12,
          blockNumber: 112,
          timestamp: 1_700_001_000,
          data: {
            emittedFrom: TREASURY,
            roundId: '1',
            token: TOKEN,
            totalTokenAmount: '5000',
            totalPointsAmount: '10000',
            deadline: '1700604800',
          },
        },
        commitInbox,
      );

      const [round] = await service.getTreasuryRewardsRounds({});
      expect(typeof round.totalTokenAmount).toBe('string');
      expect(round.totalTokenAmount).toBe('5000');
      expect(typeof round.burnedPointsAmount).toBe('string');
    });

    test('filters are forwarded to the repository', async () => {
      await service.processProposalCreated(
        {
          name: 'Governance_ProposalCreated',
          address: GOVERNANCE,
          chainId: CHAIN_ID,
          transactionHash: '0xtx5',
          logIndex: 4,
          blockNumber: 104,
          timestamp: 1_700_000_400,
          data: {
            emittedFrom: GOVERNANCE,
            proposalId: '7',
            proposer: USER_A,
            target: TREASURY,
            data: '0xdeadbeef',
            description: 'desc',
            creationTime: '1700000400',
            endTime: '1700086800',
          },
        },
        commitInbox,
      );

      expect(await service.getProposals({ filter: { proposalId: '7' } })).toHaveLength(1);
      expect(await service.getProposals({ filter: { proposalId: '999' } })).toHaveLength(0);
    });

    test('every read method returns an array when nothing matches', async () => {
      expect(await service.getDaoUsers({})).toEqual([]);
      expect(await service.getPlatformTokenTransfers({})).toEqual([]);
      expect(await service.getStakingHistory({})).toEqual([]);
      expect(await service.getProposals({})).toEqual([]);
      expect(await service.getProposalVotes({})).toEqual([]);
      expect(await service.getTimelockTasks({})).toEqual([]);
      expect(await service.getTreasuryWithdrawals({})).toEqual([]);
      expect(await service.getTreasuryRewardsRounds({})).toEqual([]);
      expect(await service.getTreasuryRewardsRoundClaims({})).toEqual([]);
    });
  });

  /* ------------------------------------------------------------- inbox */

  describe('inbox marker', () => {
    test('every handler commits the inbox marker exactly once', async () => {
      const events = [
        ['processTokensLocked', {
          name: 'DaoStaking_TokensLocked',
          address: STAKING,
          chainId: CHAIN_ID,
          transactionHash: '0xtxL',
          logIndex: 20,
          blockNumber: 120,
          timestamp: 1,
          data: { emittedFrom: STAKING, user: USER_A, unlockTimestamp: '1700086400' },
        }],
        ['processRoundStopped', {
          name: 'Treasury_RoundStopped',
          address: TREASURY,
          chainId: CHAIN_ID,
          transactionHash: '0xtxS',
          logIndex: 21,
          blockNumber: 121,
          timestamp: 1,
          data: {
            emittedFrom: TREASURY,
            roundId: '9',
            burnedPointsAmount: '0',
            burnedTokenAmount: '0',
            stoppedAt: '1',
          },
        }],
      ] as const;

      for (const [method, event] of events) {
        commitInbox.mockClear();
        // @ts-expect-error — оба хендлера принимают одинаковую форму (event, commitInbox)
        await service[method](event, commitInbox);
        expect(commitInbox).toHaveBeenCalledTimes(1);
      }
    });

    test('a repository failure prevents the inbox commit', async () => {
      users.setStakingLockTimestamp.mockRejectedValueOnce(new Error('db is down'));

      await expect(
        service.processTokensLocked(
          {
            name: 'DaoStaking_TokensLocked',
            address: STAKING,
            chainId: CHAIN_ID,
            transactionHash: '0xtxL',
            logIndex: 20,
            blockNumber: 120,
            timestamp: 1,
            data: { emittedFrom: STAKING, user: USER_A, unlockTimestamp: '1700086400' },
          },
          commitInbox,
        ),
      ).rejects.toThrow('db is down');

      expect(commitInbox).not.toHaveBeenCalled();
    });
  });
});
