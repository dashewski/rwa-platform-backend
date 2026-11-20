/**
 * Unit tests for LoyaltyService.
 *
 * Scope: the service layer only. The six repositories are replaced with
 * in-memory fakes (tests/fakes/*.fake.ts) and the signers-manager Eden client
 * with a fake envelope, so these tests need no database, no broker and no
 * network. Run with `bun test` from services/loyalty.
 */
import { beforeEach, describe, expect, mock, test } from 'bun:test';
import mongoose from 'mongoose';
import { ethers } from 'ethers';
import { AppError } from '@shared/errors/app-errors';
import type { BlockchainEvent } from '@shared/blockchain';
import { LoyaltyService } from '../src/services/loyalty.service';
import type { ProtocolFeesRepository } from '../src/repositories/protocolFees.repository';
import type { ReferralRepository } from '../src/repositories/referral.repository';
import type { ReferrerBalanceRepository } from '../src/repositories/referrerBalance.repository';
import type { ReferrerRewardRepository } from '../src/repositories/referrerReward.repository';
import type { ReferrerWithdrawalRepository } from '../src/repositories/referrerWithdrawal.repository';
import type { UserFeesRepository } from '../src/repositories/userFees.repository';
import type { SignersManagerClient } from '../src/clients/eden.clients';
import {
  createFakeProtocolFeesRepository,
  type FakeProtocolFeesRepository,
} from './fakes/protocolFees.repository.fake';
import { createFakeReferralRepository, type FakeReferralRepository } from './fakes/referral.repository.fake';
import {
  createFakeReferrerBalanceRepository,
  type FakeReferrerBalanceRepository,
} from './fakes/referrerBalance.repository.fake';
import {
  createFakeReferrerRewardRepository,
  type FakeReferrerRewardRepository,
} from './fakes/referrerReward.repository.fake';
import {
  createFakeReferrerWithdrawalRepository,
  type FakeReferrerWithdrawalRepository,
} from './fakes/referrerWithdrawal.repository.fake';
import { createFakeUserFeesRepository, type FakeUserFeesRepository } from './fakes/userFees.repository.fake';
import {
  createFakeSignersManagerClient,
  FAKE_SIGNERS_TASK_ID,
  type FakeSignersManagerClient,
} from './fakes/signersManager.client.fake';

const CHAIN_ID = '97';
const UNSUPPORTED_CHAIN_ID = '56';
const REFERRAL_TREASURY_ADDRESS = '0xcf56E77069cC2aBfA6c1Df9bfD4155F782697B9D';
const USER_WALLET = '0x1111111111111111111111111111111111111111';
const REFERRER_WALLET = '0x2222222222222222222222222222222222222222';
const TOKEN_ADDRESS = '0x3333333333333333333333333333333333333333';
const RWA_ADDRESS = '0x4444444444444444444444444444444444444444';
const POOL_ADDRESS = '0x5555555555555555555555555555555555555555';
const TRANSACTION_HASH = '0x' + 'ab'.repeat(32);
const LOG_INDEX = 7;
const BLOCK_NUMBER = 123456;

// 1000 basis points = 10% of the collected commission.
const REFERRAL_REWARD_BASIS_POINTS = 1000;

// Checksum-cased variant of a valid 20-byte address; the service lowercases it.
const MIXED_CASE_WALLET = `0xAbCdEf${'0'.repeat(33)}1`;
const LOWER_CASED_WALLET = MIXED_CASE_WALLET.toLowerCase();

const SUPPORTED_NETWORKS = [{ chainId: CHAIN_ID, referralTreasuryAddress: REFERRAL_TREASURY_ADDRESS }];
const FEE_TOKEN_DECIMALS: Record<string, Record<string, number>> = {
  [CHAIN_ID]: { [TOKEN_ADDRESS]: 18 },
};

type FeeCollectedSyntheticEvent = BlockchainEvent<{
  sender: string;
  amount: string;
  feeToken: string;
  rwaAddress: string;
  poolAddress: string;
}>;

type RwaMintedSyntheticEvent = BlockchainEvent<{
  emittedFrom: string;
  minter: string;
  rwaAmountMinted: string;
  holdAmountPaid: string;
  feePaid: string;
  percentBefore: string;
  userPercent: string;
  targetReached: boolean;
  rwaAddress: string;
  holdToken: string;
}>;

type RwaBurnedSyntheticEvent = BlockchainEvent<{
  emittedFrom: string;
  burner: string;
  rwaAmountBurned: string;
  holdAmountReceived: string;
  bonusAmountReceived: string;
  holdFeePaid: string;
  bonusFeePaid: string;
  percentBefore: string;
  userPercent: string;
  targetReached: boolean;
  rwaAddress: string;
  holdToken: string;
}>;

type TreasuryWithdrawnSyntheticEvent = BlockchainEvent<{ user: string; token: string; amount: string }>;

function buildRwaFeeEvent(
  overrides: { sender?: string; amount?: string; feeToken?: string } = {},
): FeeCollectedSyntheticEvent {
  return {
    data: {
      sender: overrides.sender ?? LOWER_CASED_WALLET,
      amount: overrides.amount ?? '1000000',
      feeToken: overrides.feeToken ?? TOKEN_ADDRESS,
      rwaAddress: RWA_ADDRESS,
      poolAddress: POOL_ADDRESS,
    },
    chainId: CHAIN_ID,
    name: 'Factory_CreateRWAFeeCollected',
    address: RWA_ADDRESS,
    timestamp: 1_700_000_000,
    transactionHash: TRANSACTION_HASH,
    logIndex: LOG_INDEX,
    blockNumber: BLOCK_NUMBER,
  };
}

function buildPoolFeeEvent(
  overrides: { sender?: string; amount?: string; feeToken?: string } = {},
): FeeCollectedSyntheticEvent {
  return {
    ...buildRwaFeeEvent(overrides),
    name: 'Factory_CreatePoolFeeCollected',
    address: POOL_ADDRESS,
  };
}

function buildRwaMintedEvent(overrides: { minter?: string; feePaid?: string } = {}): RwaMintedSyntheticEvent {
  return {
    data: {
      emittedFrom: POOL_ADDRESS,
      minter: overrides.minter ?? LOWER_CASED_WALLET,
      rwaAmountMinted: '1000000000000000000',
      holdAmountPaid: '1000000000000000000',
      feePaid: overrides.feePaid ?? '5000000',
      percentBefore: '0',
      userPercent: '1',
      targetReached: true,
      rwaAddress: RWA_ADDRESS,
      holdToken: TOKEN_ADDRESS,
    },
    chainId: CHAIN_ID,
    name: 'Pool_RwaMinted',
    address: POOL_ADDRESS,
    timestamp: 1_700_000_000,
    transactionHash: TRANSACTION_HASH,
    logIndex: LOG_INDEX,
    blockNumber: BLOCK_NUMBER,
  };
}

function buildRwaBurnedEvent(
  overrides: { burner?: string; holdFeePaid?: string; bonusFeePaid?: string } = {},
): RwaBurnedSyntheticEvent {
  return {
    data: {
      emittedFrom: POOL_ADDRESS,
      burner: overrides.burner ?? LOWER_CASED_WALLET,
      rwaAmountBurned: '1000000000000000000',
      holdAmountReceived: '900000',
      bonusAmountReceived: '100000',
      holdFeePaid: overrides.holdFeePaid ?? '3000000',
      bonusFeePaid: overrides.bonusFeePaid ?? '1000000',
      percentBefore: '0',
      userPercent: '1',
      targetReached: true,
      rwaAddress: RWA_ADDRESS,
      holdToken: TOKEN_ADDRESS,
    },
    chainId: CHAIN_ID,
    name: 'Pool_RwaBurned',
    address: POOL_ADDRESS,
    timestamp: 1_700_000_000,
    transactionHash: TRANSACTION_HASH,
    logIndex: LOG_INDEX,
    blockNumber: BLOCK_NUMBER,
  };
}

function buildTreasuryWithdrawnEvent(
  overrides: { user?: string; token?: string; amount?: string } = {},
): TreasuryWithdrawnSyntheticEvent {
  return {
    data: {
      user: overrides.user ?? LOWER_CASED_WALLET,
      token: overrides.token ?? TOKEN_ADDRESS,
      amount: overrides.amount ?? '700',
    },
    chainId: CHAIN_ID,
    name: 'ReferralTreasury_Withdrawn',
    address: REFERRAL_TREASURY_ADDRESS,
    timestamp: 1_700_000_000,
    transactionHash: TRANSACTION_HASH,
    logIndex: LOG_INDEX,
    blockNumber: BLOCK_NUMBER,
  };
}

/**
 * Independently recomputes the withdraw message hash the service must produce
 * (spec-level assertion, mirrors the encoding used by the contract).
 */
function expectedWithdrawMessageHash(amount: string, expired: number): string {
  return ethers.solidityPackedKeccak256(
    ['uint256', 'address', 'address', 'string', 'address', 'uint256', 'uint256'],
    [
      BigInt(CHAIN_ID),
      ethers.getAddress(REFERRAL_TREASURY_ADDRESS),
      ethers.getAddress(REFERRER_WALLET),
      'withdraw',
      ethers.getAddress(TOKEN_ADDRESS),
      BigInt(amount),
      BigInt(expired),
    ],
  );
}

describe('LoyaltyService (unit, fake repositories and clients)', () => {
  let protocolFees: FakeProtocolFeesRepository;
  let referrals: FakeReferralRepository;
  let balances: FakeReferrerBalanceRepository;
  let rewards: FakeReferrerRewardRepository;
  let withdrawals: FakeReferrerWithdrawalRepository;
  let userFees: FakeUserFeesRepository;
  let signers: FakeSignersManagerClient;
  // The proxy appends the commit closure, so the call sites keep one argument.
  let service: any;
  let commitInbox: ReturnType<typeof mock<() => Promise<void>>>;

  beforeEach(() => {
    protocolFees = createFakeProtocolFeesRepository();
    referrals = createFakeReferralRepository();
    balances = createFakeReferrerBalanceRepository();
    rewards = createFakeReferrerRewardRepository();
    withdrawals = createFakeReferrerWithdrawalRepository();
    userFees = createFakeUserFeesRepository();
    signers = createFakeSignersManagerClient();

    // The service writes its rows and the inbox marker in one transaction.
    (mongoose.connection as unknown as { transaction: unknown }).transaction = async <T>(
      fn: () => Promise<T>,
    ): Promise<T> => fn();

    commitInbox = mock(async (): Promise<void> => undefined);

    const raw = new LoyaltyService(
      protocolFees as unknown as ProtocolFeesRepository,
      referrals as unknown as ReferralRepository,
      balances as unknown as ReferrerBalanceRepository,
      rewards as unknown as ReferrerRewardRepository,
      withdrawals as unknown as ReferrerWithdrawalRepository,
      userFees as unknown as UserFeesRepository,
      REFERRAL_REWARD_BASIS_POINTS,
      FEE_TOKEN_DECIMALS,
      signers as unknown as SignersManagerClient,
      SUPPORTED_NETWORKS,
    );
    // Every handler takes the commit closure: the proxy appends it.
    service = new Proxy(raw, {
      get: (target, property, receiver) => {
        const value = Reflect.get(target, property, receiver);
        if (typeof value !== 'function') return value;

        return (...args: unknown[]) => value.apply(target, [...args, commitInbox]);
      },
    }) as LoyaltyService;
  });

  /** Seeds the referral row of a user that was invited by REFERRER_WALLET. */
  function seedReferredUser(overrides: Partial<Parameters<FakeReferralRepository['seed']>[0]> = {}) {
    return referrals.seed({
      userWallet: LOWER_CASED_WALLET,
      userId: 'user-1',
      referrerWallet: REFERRER_WALLET,
      referrerId: 'referrer-1',
      ...overrides,
    });
  }

  describe('registerReferral', () => {
    test('forwards the payload and returns a mapped referral', async () => {
      const params = {
        userWallet: MIXED_CASE_WALLET,
        userId: 'user-1',
        referrerWallet: REFERRER_WALLET,
        referrerId: 'referrer-1',
      };

      const result = await service.registerReferral(params);

      expect(referrals.create).toHaveBeenCalledWith({
        userWallet: LOWER_CASED_WALLET,
        userId: 'user-1',
        referrerWallet: REFERRER_WALLET,
        referrerId: 'referrer-1',
      });
      expect(result).toMatchObject({
        userWallet: LOWER_CASED_WALLET,
        userId: 'user-1',
        referrerWallet: REFERRER_WALLET,
        referrerId: 'referrer-1',
      });
    });

    test('creates the referrer row when the referrer has never registered', async () => {
      await service.registerReferral({
        userWallet: MIXED_CASE_WALLET,
        userId: 'user-1',
        referrerWallet: REFERRER_WALLET,
        referrerId: 'referrer-1',
      });

      // The referrer needs a row of their own, otherwise their withdrawals
      // cannot be matched to a referrerId.
      expect(referrals.createIfAbsent).toHaveBeenCalledWith(REFERRER_WALLET, 'referrer-1');
    });

    test('does not touch the referrer row when no referrer is given', async () => {
      await service.registerReferral({ userWallet: MIXED_CASE_WALLET, userId: 'user-1' });

      expect(referrals.createIfAbsent).toHaveBeenCalledTimes(0);
      expect(referrals.create).toHaveBeenCalledWith({
        userWallet: LOWER_CASED_WALLET,
        userId: 'user-1',
        referrerWallet: undefined,
        referrerId: undefined,
      });
    });

    test('rejects a user that already has a referrer', async () => {
      referrals.seed({ userWallet: USER_WALLET, userId: 'user-1' });

      await expect(
        service.registerReferral({ userWallet: USER_WALLET, userId: 'user-1' }),
      ).rejects.toMatchObject({ statusCode: 409, code: 'NOT_ALLOWED' });
      expect(referrals.create).toHaveBeenCalledTimes(0);
    });

    test('rejects self-referral by userId', async () => {
      await expect(
        service.registerReferral({ userWallet: USER_WALLET, userId: 'user-1', referrerId: 'user-1' }),
      ).rejects.toMatchObject({ statusCode: 409, code: 'NOT_ALLOWED' });
    });

    test('rejects self-referral by wallet regardless of case', async () => {
      await expect(
        service.registerReferral({
          userWallet: MIXED_CASE_WALLET,
          userId: 'user-1',
          referrerWallet: LOWER_CASED_WALLET,
          referrerId: 'referrer-1',
        }),
      ).rejects.toMatchObject({ statusCode: 409, code: 'NOT_ALLOWED' });
    });
  });

  describe('processCreateRWAFeeCollected', () => {
    test('records the fee row and the user total without a referral', async () => {
      await service.processCreateRWAFeeCollected(buildRwaFeeEvent());

      expect(protocolFees.create).toHaveBeenCalledTimes(1);
      expect(protocolFees.create.mock.calls[0][0]).toMatchObject({
        eventType: 'Factory_CreateRWAFeeCollected',
        chainId: CHAIN_ID,
        userWallet: LOWER_CASED_WALLET,
        feeToken: TOKEN_ADDRESS,
        rwaAddress: RWA_ADDRESS,
        transactionHash: TRANSACTION_HASH,
        logIndex: LOG_INDEX,
        blockNumber: BLOCK_NUMBER,
      });
      expect(userFees.addProtocolFees).toHaveBeenCalledWith(
        LOWER_CASED_WALLET,
        CHAIN_ID,
        TOKEN_ADDRESS,
        '1000000',
      );
      // No referral row -> nobody gets a reward, but the event is still committed.
      expect(rewards.create).toHaveBeenCalledTimes(0);
      expect(balances.addRewardAmount).toHaveBeenCalledTimes(0);
      expect(commitInbox).toHaveBeenCalledTimes(1);
    });

    test('lowercases the sender and the fee token before every write', async () => {
      await service.processCreateRWAFeeCollected(
        buildRwaFeeEvent({ sender: MIXED_CASE_WALLET, feeToken: ethers.getAddress(TOKEN_ADDRESS) }),
      );

      expect(protocolFees.create.mock.calls[0][0]).toMatchObject({
        userWallet: LOWER_CASED_WALLET,
        feeToken: TOKEN_ADDRESS,
      });
      expect(userFees.addProtocolFees).toHaveBeenCalledWith(
        LOWER_CASED_WALLET,
        CHAIN_ID,
        TOKEN_ADDRESS,
        '1000000',
      );
    });

    test('credits the referrer with the configured basis points', async () => {
      seedReferredUser();

      await service.processCreateRWAFeeCollected(buildRwaFeeEvent({ amount: '1000000' }));

      // 10% of 1000000 = 100000, computed through BigInt in the service.
      expect(rewards.create).toHaveBeenCalledWith({
        referrerWallet: REFERRER_WALLET,
        referrerId: 'referrer-1',
        chainId: CHAIN_ID,
        tokenAddress: TOKEN_ADDRESS,
        referralWallet: LOWER_CASED_WALLET,
        amount: '100000',
        transactionHash: TRANSACTION_HASH,
        logIndex: LOG_INDEX,
        blockNumber: BLOCK_NUMBER,
      });
      expect(balances.addRewardAmount).toHaveBeenCalledWith(
        REFERRER_WALLET,
        'referrer-1',
        CHAIN_ID,
        TOKEN_ADDRESS,
        '100000',
      );
    });

    test('keeps BigInt precision for commissions above Number.MAX_SAFE_INTEGER', async () => {
      seedReferredUser();

      await service.processCreateRWAFeeCollected(buildRwaFeeEvent({ amount: '9007199254740993000000' }));

      // 9007199254740993000000 * 10% = 900719925474099300000 exactly.
      expect(balances.addRewardAmount).toHaveBeenCalledWith(
        REFERRER_WALLET,
        'referrer-1',
        CHAIN_ID,
        TOKEN_ADDRESS,
        '900719925474099300000',
      );
    });

    test('floors the reward for commissions that do not divide evenly', async () => {
      seedReferredUser();

      await service.registerReferral.length; // keep the fake warmed up
      await service.processCreateRWAFeeCollected(buildRwaFeeEvent({ amount: '9' }));

      // 9 * 10% = 0.9 -> 0 (BigInt division floors).
      expect(balances.addRewardAmount).toHaveBeenCalledWith(
        REFERRER_WALLET,
        'referrer-1',
        CHAIN_ID,
        TOKEN_ADDRESS,
        '0',
      );
    });

    test('skips the reward for a re-delivered event (duplicate reward key)', async () => {
      seedReferredUser();
      const duplicateKeyError = Object.assign(new Error('E11000 duplicate key error'), { code: 11000 });
      rewards.create.mockImplementationOnce(async () => {
        throw duplicateKeyError;
      });

      await service.processCreateRWAFeeCollected(buildRwaFeeEvent());

      expect(rewards.create).toHaveBeenCalledTimes(1);
      // The balance must not move when the reward row was already written.
      expect(balances.addRewardAmount).toHaveBeenCalledTimes(0);
    });

    test('propagates non-duplicate errors from the reward write', async () => {
      seedReferredUser();
      rewards.create.mockImplementationOnce(async () => {
        throw new AppError({ message: 'boom', statusCode: 500, code: 'INTERNAL_ERROR' });
      });

      await expect(service.processCreateRWAFeeCollected(buildRwaFeeEvent())).rejects.toMatchObject({
        statusCode: 500,
      });
      expect(commitInbox).toHaveBeenCalledTimes(0);
    });
  });

  describe('processCreatePoolFeeCollected', () => {
    test('records the pool address and pays the referrer', async () => {
      seedReferredUser();

      await service.processCreatePoolFeeCollected(buildPoolFeeEvent({ amount: '2000000' }));

      expect(protocolFees.create.mock.calls[0][0]).toMatchObject({
        eventType: 'Factory_CreatePoolFeeCollected',
        poolAddress: POOL_ADDRESS,
        rwaAddress: RWA_ADDRESS,
        feeToken: TOKEN_ADDRESS,
      });
      expect(balances.addRewardAmount).toHaveBeenCalledWith(
        REFERRER_WALLET,
        'referrer-1',
        CHAIN_ID,
        TOKEN_ADDRESS,
        '200000',
      );
    });
  });

  describe('processRwaMinted', () => {
    test('records the buy commission keyed by the pool and the hold token', async () => {
      await service.processRwaMinted(buildRwaMintedEvent({ feePaid: '5000000' }));

      expect(protocolFees.create.mock.calls[0][0]).toMatchObject({
        eventType: 'Pool_RwaMinted',
        userWallet: LOWER_CASED_WALLET,
        feeToken: TOKEN_ADDRESS,
        poolAddress: POOL_ADDRESS,
        rwaAddress: RWA_ADDRESS,
      });
      expect(userFees.addProtocolFees).toHaveBeenCalledWith(
        LOWER_CASED_WALLET,
        CHAIN_ID,
        TOKEN_ADDRESS,
        '5000000',
      );
      expect(commitInbox).toHaveBeenCalledTimes(1);
    });

    test('pays the referrer reward on the mint fee', async () => {
      seedReferredUser();

      await service.processRwaMinted(buildRwaMintedEvent({ feePaid: '5000000' }));

      expect(balances.addRewardAmount).toHaveBeenCalledWith(
        REFERRER_WALLET,
        'referrer-1',
        CHAIN_ID,
        TOKEN_ADDRESS,
        '500000',
      );
    });
  });

  describe('processRwaBurned', () => {
    test('records the sell commission as the sum of hold and bonus fees', async () => {
      await service.processRwaBurned(buildRwaBurnedEvent({ holdFeePaid: '3000000', bonusFeePaid: '1000000' }));

      expect(protocolFees.create.mock.calls[0][0]).toMatchObject({
        eventType: 'Pool_RwaBurned',
        userWallet: LOWER_CASED_WALLET,
        feeToken: TOKEN_ADDRESS,
        poolAddress: POOL_ADDRESS,
        rwaAddress: RWA_ADDRESS,
      });
      expect(userFees.addProtocolFees).toHaveBeenCalledWith(
        LOWER_CASED_WALLET,
        CHAIN_ID,
        TOKEN_ADDRESS,
        '4000000',
      );
    });

    test('sums the fees exactly with BigInt for values above Number.MAX_SAFE_INTEGER', async () => {
      seedReferredUser();

      await service.processRwaBurned(
        buildRwaBurnedEvent({ holdFeePaid: '9007199254740993000000', bonusFeePaid: '9007199254740993000000' }),
      );

      expect(userFees.addProtocolFees).toHaveBeenCalledWith(
        LOWER_CASED_WALLET,
        CHAIN_ID,
        TOKEN_ADDRESS,
        '18014398509481986000000',
      );
    });
  });

  describe('processReferralTreasuryWithdrawn', () => {
    test('throws NOT_FOUND when the referrer has no referral row', async () => {
      await expect(
        service.processReferralTreasuryWithdrawn(buildTreasuryWithdrawnEvent({ user: REFERRER_WALLET })),
      ).rejects.toMatchObject({ statusCode: 404, code: 'NOT_FOUND' });

      expect(withdrawals.create).toHaveBeenCalledTimes(0);
      expect(balances.addWithdrawnAmount).toHaveBeenCalledTimes(0);
    });

    test('stores the withdrawal and grows the withdrawn total', async () => {
      referrals.seed({ userWallet: REFERRER_WALLET, userId: 'referrer-1' });

      await service.processReferralTreasuryWithdrawn(
        buildTreasuryWithdrawnEvent({ user: REFERRER_WALLET, amount: '700' }),
      );

      expect(withdrawals.create).toHaveBeenCalledWith({
        referrerWallet: REFERRER_WALLET,
        referrerId: 'referrer-1',
        chainId: CHAIN_ID,
        tokenAddress: TOKEN_ADDRESS,
        amount: '700',
        transactionHash: TRANSACTION_HASH,
        logIndex: LOG_INDEX,
        blockNumber: BLOCK_NUMBER,
      });
      expect(balances.addWithdrawnAmount).toHaveBeenCalledWith(
        REFERRER_WALLET,
        'referrer-1',
        CHAIN_ID,
        TOKEN_ADDRESS,
        '700',
      );
      expect(commitInbox).toHaveBeenCalledTimes(1);
    });
  });

  describe('createReferrerWithdrawTask', () => {
    const taskParams = {
      referrerWallet: REFERRER_WALLET,
      referrerId: 'referrer-1',
      chainId: CHAIN_ID,
      tokenAddress: TOKEN_ADDRESS,
      amount: '1000',
    };

    test('rejects an unsupported chain id before any lookup', async () => {
      await expect(
        service.createReferrerWithdrawTask({ ...taskParams, chainId: UNSUPPORTED_CHAIN_ID }),
      ).rejects.toMatchObject({ statusCode: 403, code: 'NOT_ALLOWED' });

      expect(balances.findByReferrerAndToken).toHaveBeenCalledTimes(0);
    });

    test('rejects a token without any referral rewards', async () => {
      await expect(service.createReferrerWithdrawTask(taskParams)).rejects.toMatchObject({
        statusCode: 403,
        code: 'NOT_ALLOWED',
      });
      expect(signers.createSignatureTask.post).toHaveBeenCalledTimes(0);
    });

    test('rejects an amount above the available rewards', async () => {
      balances.seed({
        referrerWallet: REFERRER_WALLET,
        referrerId: 'referrer-1',
        chainId: CHAIN_ID,
        tokenAddress: TOKEN_ADDRESS,
        totalRewardAmount: '500',
      });

      await expect(service.createReferrerWithdrawTask(taskParams)).rejects.toMatchObject({
        statusCode: 403,
        code: 'NOT_ALLOWED',
      });
    });

    test('rejects when nothing is left after previous withdrawals', async () => {
      balances.seed({
        referrerWallet: REFERRER_WALLET,
        referrerId: 'referrer-1',
        chainId: CHAIN_ID,
        tokenAddress: TOKEN_ADDRESS,
        totalRewardAmount: '1000',
        totalWithdrawnAmount: '1000',
      });

      await expect(service.createReferrerWithdrawTask(taskParams)).rejects.toMatchObject({
        statusCode: 403,
        code: 'NOT_ALLOWED',
      });
    });

    test('rejects while the cooldown window is active', async () => {
      balances.seed({
        referrerWallet: REFERRER_WALLET,
        referrerId: 'referrer-1',
        chainId: CHAIN_ID,
        tokenAddress: TOKEN_ADDRESS,
        totalRewardAmount: '10000',
        taskCooldown: Math.floor(Date.now() / 1000) + 3600,
      });

      await expect(service.createReferrerWithdrawTask(taskParams)).rejects.toMatchObject({
        statusCode: 403,
        code: 'NOT_ALLOWED',
      });
      expect(signers.createSignatureTask.post).toHaveBeenCalledTimes(0);
    });

    test('creates the signer task, stores the window and returns the mapped balance', async () => {
      balances.seed({
        referrerWallet: REFERRER_WALLET,
        referrerId: 'referrer-1',
        chainId: CHAIN_ID,
        tokenAddress: TOKEN_ADDRESS,
        totalRewardAmount: '10000',
      });

      const result = await service.createReferrerWithdrawTask(taskParams);

      // The hash now carries `expired` as its last preimage field, so the
      // assertion recomputes it from the expiry actually passed to signers
      // instead of hard-coding a value the test cannot know up front.
      const taskCall = signers.createSignatureTask.post.mock.calls[0][0];
      // bun's toMatchObject writes the asymmetric matchers back into the target,
      // so the plain values must be captured before any expectation touches it.
      const taskExpired = taskCall.expired;
      const taskHash = taskCall.hash;

      expect(taskCall).toMatchObject({
        ownerId: 'referrer-1',
        ownerType: 'user',
        expired: expect.any(Number),
        requiredSignatures: 3,
      });
      expect(typeof taskExpired).toBe('number');
      expect(taskHash).toBe(expectedWithdrawMessageHash('1000', taskExpired));
      expect(balances.setWithdrawTask).toHaveBeenCalledWith(
        REFERRER_WALLET,
        'referrer-1',
        CHAIN_ID,
        TOKEN_ADDRESS,
        expect.objectContaining({
          taskId: FAKE_SIGNERS_TASK_ID,
          taskExpiredAt: expect.any(Number),
          taskCooldown: expect.any(Number),
        }),
      );
      expect(result).toMatchObject({
        referrerWallet: REFERRER_WALLET,
        taskId: FAKE_SIGNERS_TASK_ID,
        totalRewardAmount: '10000',
        totalWithdrawnAmount: '0',
      });
    });

    test('releases the cooldown and stores nothing when the signer service fails', async () => {
      balances.seed({
        referrerWallet: REFERRER_WALLET,
        referrerId: 'referrer-1',
        chainId: CHAIN_ID,
        tokenAddress: TOKEN_ADDRESS,
        totalRewardAmount: '10000',
      });
      signers.createSignatureTask.post.mockImplementationOnce(async () => {
        throw new AppError({ message: 'signers down', statusCode: 502, code: 'BAD_GATEWAY' });
      });

      await expect(service.createReferrerWithdrawTask(taskParams)).rejects.toMatchObject({ statusCode: 502 });

      expect(balances.releaseWithdrawTask).toHaveBeenCalledWith(
        REFERRER_WALLET,
        'referrer-1',
        CHAIN_ID,
        TOKEN_ADDRESS,
      );
      expect(balances.setWithdrawTask).toHaveBeenCalledTimes(0);
    });

    test('releases the cooldown when the signer service returns an error envelope', async () => {
      balances.seed({
        referrerWallet: REFERRER_WALLET,
        referrerId: 'referrer-1',
        chainId: CHAIN_ID,
        tokenAddress: TOKEN_ADDRESS,
        totalRewardAmount: '10000',
      });
      signers.createSignatureTask.post.mockImplementationOnce(async () => ({
        data: null,
        error: new AppError({ message: 'signers down', statusCode: 502, code: 'BAD_GATEWAY' }),
      }));

      await expect(service.createReferrerWithdrawTask(taskParams)).rejects.toMatchObject({ statusCode: 502 });
      expect(balances.releaseWithdrawTask).toHaveBeenCalledTimes(1);
    });

    test('allows a new task once the cooldown expired', async () => {
      balances.seed({
        referrerWallet: REFERRER_WALLET,
        referrerId: 'referrer-1',
        chainId: CHAIN_ID,
        tokenAddress: TOKEN_ADDRESS,
        totalRewardAmount: '10000',
        totalWithdrawnAmount: '4000',
        taskCooldown: Math.floor(Date.now() / 1000) - 10,
      });

      const result = await service.createReferrerWithdrawTask(taskParams);

      expect(signers.createSignatureTask.post).toHaveBeenCalledTimes(1);
      // The already withdrawn part stays untouched.
      expect(result.totalWithdrawnAmount).toBe('4000');
    });
  });

  describe('read APIs', () => {
    test('getProtocolFees: forwards filter/sort/pagination and maps rows to plain DTOs', async () => {
      protocolFees.seed({
        eventType: 'Factory_CreateRWAFeeCollected',
        chainId: CHAIN_ID,
        userWallet: USER_WALLET,
        feeToken: TOKEN_ADDRESS,
        rwaAddress: RWA_ADDRESS,
        amount: '1000',
        transactionHash: TRANSACTION_HASH,
        logIndex: LOG_INDEX,
        blockNumber: BLOCK_NUMBER,
      });

      const result = await service.getProtocolFees({
        filter: { userWallet: USER_WALLET },
        sort: { createdAt: 'desc' },
        limit: 10,
        offset: 0,
      });

      expect(protocolFees.findAll).toHaveBeenCalledWith({ userWallet: USER_WALLET }, { createdAt: 'desc' }, 10, 0);
      expect(result).toHaveLength(1);
      expect(result[0]).toMatchObject({
        eventType: 'Factory_CreateRWAFeeCollected',
        userWallet: USER_WALLET,
        feeToken: TOKEN_ADDRESS,
        amount: '1000',
      });
      // Mapped through mapProtocolFees: no Decimal128 leaks out.
      expect(typeof result[0].amount).toBe('string');
    });

    test('getReferrals: forwards the filter and maps referral rows', async () => {
      seedReferredUser();

      const result = await service.getReferrals({ filter: { userId: 'user-1' }, limit: 10, offset: 0 });

      expect(referrals.findAll).toHaveBeenCalledWith({ userId: 'user-1' }, undefined, 10, 0);
      expect(result).toHaveLength(1);
      expect(result[0]).toMatchObject({
        userWallet: LOWER_CASED_WALLET,
        referrerWallet: REFERRER_WALLET,
        referrerId: 'referrer-1',
      });
    });

    test('getReferrals: maps a referral without referrer to a DTO without referrer fields', async () => {
      referrals.seed({ userWallet: USER_WALLET, userId: 'user-1' });

      const result = await service.getReferrals({ filter: { userId: 'user-1' } });

      expect(result[0].referrerWallet).toBeUndefined();
      expect(result[0].referrerId).toBeUndefined();
    });

    test('getReferrerBalances: forwards the filter and maps balance rows', async () => {
      balances.seed({
        referrerWallet: REFERRER_WALLET,
        referrerId: 'referrer-1',
        chainId: CHAIN_ID,
        tokenAddress: TOKEN_ADDRESS,
        totalRewardAmount: '5000',
        totalWithdrawnAmount: '1000',
      });

      const result = await service.getReferrerBalances({ filter: { referrerId: 'referrer-1' } });

      expect(result).toHaveLength(1);
      expect(result[0]).toMatchObject({
        referrerWallet: REFERRER_WALLET,
        totalRewardAmount: '5000',
        totalWithdrawnAmount: '1000',
      });
    });

    test('getReferrerRewards: forwards the filter and maps accrual rows', async () => {
      rewards.seed({
        referrerWallet: REFERRER_WALLET,
        referrerId: 'referrer-1',
        referralWallet: LOWER_CASED_WALLET,
        chainId: CHAIN_ID,
        tokenAddress: TOKEN_ADDRESS,
        amount: '100',
        transactionHash: TRANSACTION_HASH,
        logIndex: LOG_INDEX,
        blockNumber: BLOCK_NUMBER,
      });

      const result = await service.getReferrerRewards({ filter: { referrerId: 'referrer-1' } });

      expect(result).toHaveLength(1);
      expect(result[0]).toMatchObject({
        referralWallet: LOWER_CASED_WALLET,
        amount: '100',
      });
    });

    test('getReferrerWithdrawals: forwards the filter and maps withdrawal rows', async () => {
      withdrawals.seed({
        referrerWallet: REFERRER_WALLET,
        referrerId: 'referrer-1',
        chainId: CHAIN_ID,
        tokenAddress: TOKEN_ADDRESS,
        amount: '700',
        transactionHash: TRANSACTION_HASH,
        logIndex: LOG_INDEX,
        blockNumber: BLOCK_NUMBER,
      });

      const result = await service.getReferrerWithdrawals({ filter: { referrerId: 'referrer-1' } });

      expect(result).toHaveLength(1);
      expect(result[0]).toMatchObject({ amount: '700', referrerWallet: REFERRER_WALLET });
    });

    test('getUserFees: returns the base tier below 100 tokens', async () => {
      const result = await service.getUserFees({
        userWallet: USER_WALLET,
        chainId: CHAIN_ID,
        feesTokenAddress: TOKEN_ADDRESS,
      });

      expect(result).toEqual({
        userWallet: USER_WALLET,
        chainId: CHAIN_ID,
        feesTokenAddress: TOKEN_ADDRESS,
        totalProtocolFees: '0',
        createRWAFee: '1000',
        createPoolFeeRatio: '1000',
      });
    });

    test('getUserFees: lowers the rates from 100 tokens', async () => {
      userFees.seed({
        userWallet: USER_WALLET,
        chainId: CHAIN_ID,
        feesTokenAddress: TOKEN_ADDRESS,
        totalProtocolFees: (100n * 10n ** 18n).toString(),
      });

      const result = await service.getUserFees({
        userWallet: USER_WALLET,
        chainId: CHAIN_ID,
        feesTokenAddress: TOKEN_ADDRESS,
      });

      expect(result.createRWAFee).toBe('550');
      expect(result.createPoolFeeRatio).toBe('550');
    });

    test('getUserFees: lowers the rates to the floor from 1000 tokens', async () => {
      userFees.seed({
        userWallet: USER_WALLET,
        chainId: CHAIN_ID,
        feesTokenAddress: TOKEN_ADDRESS,
        totalProtocolFees: (1000n * 10n ** 18n).toString(),
      });

      const result = await service.getUserFees({
        userWallet: USER_WALLET,
        chainId: CHAIN_ID,
        feesTokenAddress: TOKEN_ADDRESS,
      });

      expect(result.createRWAFee).toBe('100');
      expect(result.createPoolFeeRatio).toBe('100');
    });

    test('getUserFees: lowercases the wallet and the token before the lookup', async () => {
      await service.getUserFees({
        userWallet: ethers.getAddress(USER_WALLET),
        chainId: CHAIN_ID,
        feesTokenAddress: ethers.getAddress(TOKEN_ADDRESS),
      });

      expect(userFees.findByWalletAndToken).toHaveBeenCalledWith(USER_WALLET, CHAIN_ID, TOKEN_ADDRESS);
    });

    test('list endpoints return empty arrays when nothing matches', async () => {
      const filters = { filter: { referrerId: 'nobody' } };

      await expect(service.getProtocolFees(filters)).resolves.toEqual([]);
      await expect(service.getReferrals(filters)).resolves.toEqual([]);
      await expect(service.getReferrerBalances(filters)).resolves.toEqual([]);
      await expect(service.getReferrerRewards(filters)).resolves.toEqual([]);
      await expect(service.getReferrerWithdrawals(filters)).resolves.toEqual([]);
    });
  });
});
