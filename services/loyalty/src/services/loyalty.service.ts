import { MetricsDecorator } from '@shared/monitoring/src/metricsDecorator';
import { LogDecorator } from '@shared/monitoring/src/logDecorator';
import { ProtocolFeesRepository } from '../repositories/protocolFees.repository';
import { ReferralRepository } from '../repositories/referral.repository';
import type { BlockchainEvent } from '@shared/blockchain';
import type { SortOrder } from 'mongoose';
import mongoose from 'mongoose';
import type { IReferralEntity } from '../models/entity/referral.entity';
import type { IProtocolFeesEntity } from '../models/entity/protocolFees.entity';
import type { SignersManagerClient } from '../clients/eden.clients';
import { AppError } from '@shared/errors/app-errors';
import { ethers } from 'ethers';
import { ReferrerBalanceRepository } from '../repositories/referrerBalance.repository';
import { ReferrerRewardRepository } from '../repositories/referrerReward.repository';
import { ReferrerWithdrawalRepository } from '../repositories/referrerWithdrawal.repository';
import { UserFeesRepository } from '../repositories/userFees.repository';
import type { IReferrerBalanceEntity } from '../models/entity/referrerBalance.entity';
import type { IReferrerRewardEntity } from '../models/entity/referrerReward.entity';
import type { IReferrerWithdrawalEntity } from '../models/entity/referrerWithdrawal.entity';
import { TraceDecorator } from '@shared/monitoring/src/traceDecorator';
import { setSpanAttributes } from '@shared/monitoring/src/tracing';

interface NetworkConfig {
  chainId: string;
  referralTreasuryAddress: string;
}

export class LoyaltyService {
  constructor(
    private readonly protocolFeesRepository: ProtocolFeesRepository,
    private readonly referralRepository: ReferralRepository,
    private readonly referrerBalanceRepository: ReferrerBalanceRepository,
    private readonly referrerRewardRepository: ReferrerRewardRepository,
    private readonly referrerWithdrawalRepository: ReferrerWithdrawalRepository,
    private readonly userFeesRepository: UserFeesRepository,
    private readonly referralRewardBasisPoints: number,
    private readonly feeTokenDecimals: Record<string, Record<string, number>>,
    private readonly signersManagerClient: SignersManagerClient,
    private readonly supportedNetworks: NetworkConfig[],
  ) {
    mongoose.set('transactionAsyncLocalStorage', true);
  }

  private isChainIdSupported(chainId: string): boolean {
    return this.supportedNetworks.some((network) => network.chainId === chainId);
  }

  private getNetworkConfig(chainId: string): NetworkConfig {
    const network = this.supportedNetworks.find((network) => network.chainId === chainId);
    if (!network) {
      throw new AppError({
        message: `Chain ID ${chainId} is not supported`,
        statusCode: 403,
        code: 'NOT_ALLOWED',
      });
    }
    return network;
  }

  @TraceDecorator()
  @MetricsDecorator()
  @LogDecorator({
    args: (a) => ({
      chainId: a[0].chainId,
      transactionHash: a[0].transactionHash,
    }),
  })
  async processCreateRWAFeeCollected(
    event: BlockchainEvent<{
      sender: string;
      amount: string;
      feeToken: string;
      rwaAddress: string;
    }>,
    commitInbox: () => Promise<void>,
  ) {
    setSpanAttributes({
      wallet: event.data.sender,
      transactionHash: event.transactionHash,
      chainId: String(event.chainId),
    });
    const { amount, feeToken, rwaAddress } = event.data;
    const sender = event.data.sender.toLowerCase();
    const chainId = String(event.chainId);

    await mongoose.connection.transaction(async () => {
      await this.protocolFeesRepository.create({
        eventType: 'Factory_CreateRWAFeeCollected',
        chainId,
        userWallet: sender,
        feeToken: feeToken.toLowerCase(),
        rwaAddress: rwaAddress.toLowerCase(),
        amount: mongoose.Types.Decimal128.fromString(amount),
        transactionHash: event.transactionHash,
        logIndex: event.logIndex,
        blockNumber: event.blockNumber,
      });

      await this.userFeesRepository.addProtocolFees(sender, chainId, feeToken.toLowerCase(), amount);

      await this.processReferralReward(
        sender,
        chainId,
        feeToken,
        amount,
        event.transactionHash,
        event.logIndex,
        event.blockNumber,
      );
      await commitInbox();
    });
  }

  @TraceDecorator()
  @MetricsDecorator()
  @LogDecorator({
    args: (a) => ({
      chainId: a[0].chainId,
      transactionHash: a[0].transactionHash,
    }),
  })
  async processCreatePoolFeeCollected(
    event: BlockchainEvent<{
      sender: string;
      amount: string;
      feeToken: string;
      rwaAddress: string;
      poolAddress: string;
    }>,
    commitInbox: () => Promise<void>,
  ) {
    setSpanAttributes({
      wallet: event.data.sender,
      transactionHash: event.transactionHash,
      chainId: String(event.chainId),
    });
    const { amount, feeToken, rwaAddress, poolAddress } = event.data;
    const sender = event.data.sender.toLowerCase();
    const chainId = String(event.chainId);

    await mongoose.connection.transaction(async () => {
      await this.protocolFeesRepository.create({
        eventType: 'Factory_CreatePoolFeeCollected',
        chainId,
        userWallet: sender,
        feeToken: feeToken.toLowerCase(),
        poolAddress: poolAddress.toLowerCase(),
        rwaAddress: rwaAddress.toLowerCase(),
        amount: mongoose.Types.Decimal128.fromString(amount),
        transactionHash: event.transactionHash,
        logIndex: event.logIndex,
        blockNumber: event.blockNumber,
      });

      await this.userFeesRepository.addProtocolFees(sender, chainId, feeToken.toLowerCase(), amount);

      await this.processReferralReward(
        sender,
        chainId,
        feeToken,
        amount,
        event.transactionHash,
        event.logIndex,
        event.blockNumber,
      );
      await commitInbox();
    });
  }

  @TraceDecorator()
  @MetricsDecorator()
  @LogDecorator({
    args: (a) => ({
      chainId: a[0].chainId,
      transactionHash: a[0].transactionHash,
    }),
  })
  async processRwaMinted(
    event: BlockchainEvent<{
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
    }>,
    commitInbox: () => Promise<void>,
  ) {
    setSpanAttributes({
      wallet: event.data.minter,
      transactionHash: event.transactionHash,
      chainId: String(event.chainId),
    });
    const { emittedFrom, feePaid, rwaAddress, holdToken } = event.data;
    const minter = event.data.minter.toLowerCase();
    const chainId = String(event.chainId);

    await mongoose.connection.transaction(async () => {
      await this.protocolFeesRepository.create({
        eventType: 'Pool_RwaMinted',
        chainId,
        userWallet: minter,
        feeToken: holdToken.toLowerCase(),
        poolAddress: emittedFrom.toLowerCase(),
        rwaAddress: rwaAddress.toLowerCase(),
        amount: mongoose.Types.Decimal128.fromString(feePaid),
        transactionHash: event.transactionHash,
        logIndex: event.logIndex,
        blockNumber: event.blockNumber,
      });

      await this.userFeesRepository.addProtocolFees(minter, chainId, holdToken.toLowerCase(), feePaid);

      await this.processReferralReward(
        minter,
        chainId,
        holdToken,
        feePaid,
        event.transactionHash,
        event.logIndex,
        event.blockNumber,
      );
      await commitInbox();
    });
  }

  @TraceDecorator()
  @MetricsDecorator()
  @LogDecorator({
    args: (a) => ({
      chainId: a[0].chainId,
      transactionHash: a[0].transactionHash,
    }),
  })
  async processRwaBurned(
    event: BlockchainEvent<{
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
    }>,
    commitInbox: () => Promise<void>,
  ) {
    setSpanAttributes({
      wallet: event.data.burner,
      transactionHash: event.transactionHash,
      chainId: String(event.chainId),
    });
    const { emittedFrom, holdFeePaid, bonusFeePaid, rwaAddress, holdToken } = event.data;
    const burner = event.data.burner.toLowerCase();
    const chainId = String(event.chainId);

    const totalFee = (BigInt(holdFeePaid) + BigInt(bonusFeePaid)).toString();

    await mongoose.connection.transaction(async () => {
      await this.protocolFeesRepository.create({
        eventType: 'Pool_RwaBurned',
        chainId,
        userWallet: burner,
        feeToken: holdToken.toLowerCase(),
        poolAddress: emittedFrom.toLowerCase(),
        rwaAddress: rwaAddress.toLowerCase(),
        amount: mongoose.Types.Decimal128.fromString(totalFee),
        transactionHash: event.transactionHash,
        logIndex: event.logIndex,
        blockNumber: event.blockNumber,
      });

      await this.userFeesRepository.addProtocolFees(burner, chainId, holdToken.toLowerCase(), totalFee);

      await this.processReferralReward(
        burner,
        chainId,
        holdToken,
        totalFee,
        event.transactionHash,
        event.logIndex,
        event.blockNumber,
      );
      await commitInbox();
    });
  }

  @TraceDecorator()
  @MetricsDecorator()
  @LogDecorator({
    args: (a) => ({
      chainId: a[0].chainId,
      transactionHash: a[0].transactionHash,
    }),
  })
  async processReferralTreasuryWithdrawn(
    event: BlockchainEvent<{
      user: string;
      token: string;
      amount: string;
    }>,
    commitInbox: () => Promise<void>,
  ) {
    setSpanAttributes({
      wallet: event.data.user,
      chainId: String(event.chainId),
    });
    const { user, token, amount } = event.data;
    const referrerWallet = user.toLowerCase();
    const referrerUser = await this.referralRepository.findByUserWallet(referrerWallet);

    if (!referrerUser) {
      throw new AppError({
        message: `Referrer not found for wallet ${referrerWallet}`,
        statusCode: 404,
        code: 'NOT_FOUND',
      });
    }

    await mongoose.connection.transaction(async () => {
      await this.referrerWithdrawalRepository.create({
        referrerWallet,
        referrerId: referrerUser.userId,
        chainId: String(event.chainId),
        tokenAddress: token.toLowerCase(),
        amount,
        transactionHash: event.transactionHash,
        logIndex: event.logIndex,
        blockNumber: event.blockNumber,
      });

      await this.referrerBalanceRepository.addWithdrawnAmount(
        referrerWallet,
        referrerUser.userId,
        String(event.chainId),
        token.toLowerCase(),
        amount,
      );
      await commitInbox();
    });
  }

  @TraceDecorator()
  @MetricsDecorator()
  @LogDecorator({
    args: (a) => ({
      userWallet: a[0].userWallet,
      userId: a[0].userId,
    }),
  })
  async registerReferral(params: { userWallet: string; userId: string; referrerWallet?: string; referrerId?: string }) {
    setSpanAttributes({
      wallet: params.userWallet,
      userId: params.userId,
    });

    const existingReferral = await this.referralRepository.findByUserId(params.userId);
    if (existingReferral) {
      throw new AppError({
        message: 'User already has a referrer',
        statusCode: 409,
        code: 'NOT_ALLOWED',
      });
    }

    if (params.referrerId && params.userId === params.referrerId) {
      throw new AppError({
        message: 'User cannot refer themselves',
        statusCode: 409,
        code: 'NOT_ALLOWED',
      });
    }
    if (params.referrerWallet && params.userWallet.toLowerCase() === params.referrerWallet.toLowerCase()) {
      throw new AppError({
        message: 'User cannot refer themselves',
        statusCode: 409,
        code: 'NOT_ALLOWED',
      });
    }

    if (params.referrerId && params.referrerWallet) {
      await this.referralRepository.createIfAbsent(params.referrerWallet.toLowerCase(), params.referrerId);
    }

    const referral = await this.referralRepository.create({
      userWallet: params.userWallet.toLowerCase(),
      userId: params.userId,
      referrerWallet: params.referrerWallet?.toLowerCase(),
      referrerId: params.referrerId,
    });
    return this.mapReferral(referral);
  }

  private async processReferralReward(
    userWallet: string,
    chainId: string,
    tokenAddress: string,
    commissionAmount: string,
    transactionHash: string,
    logIndex: number,
    blockNumber: number,
  ) {
    const referral = await this.referralRepository.findByUserWallet(userWallet);

    if (!referral || !referral.referrerWallet || !referral.referrerId) {
      return;
    }

    const commission = BigInt(commissionAmount);
    const rewardAmount = ((commission * BigInt(this.referralRewardBasisPoints)) / BigInt(10000)).toString();

    try {
      await this.referrerRewardRepository.create({
        referrerWallet: referral.referrerWallet,
        referrerId: referral.referrerId,
        chainId,
        tokenAddress: tokenAddress.toLowerCase(),
        referralWallet: userWallet,
        amount: rewardAmount,
        transactionHash,
        logIndex,
        blockNumber,
      });
    } catch (error) {
      if ((error as { code?: number }).code === 11000) {
        return;
      }
      throw error;
    }

    await this.referrerBalanceRepository.addRewardAmount(
      referral.referrerWallet,
      referral.referrerId,
      chainId,
      tokenAddress.toLowerCase(),
      rewardAmount,
    );
  }

  private mapProtocolFees(fees: IProtocolFeesEntity) {
    return {
      id: fees._id.toString(),
      eventType: fees.eventType,
      chainId: fees.chainId,
      userWallet: fees.userWallet,
      feeToken: fees.feeToken,
      poolAddress: fees.poolAddress ?? undefined,
      rwaAddress: fees.rwaAddress,
      amount: fees.amount?.toString() || '0',
      transactionHash: fees.transactionHash,
      logIndex: fees.logIndex,
      blockNumber: fees.blockNumber,
      createdAt: fees.createdAt,
      updatedAt: fees.updatedAt,
    };
  }

  private mapReferral(referral: IReferralEntity) {
    return {
      id: referral._id.toString(),
      userWallet: referral.userWallet,
      userId: referral.userId,
      referrerWallet: referral.referrerWallet ?? undefined,
      referrerId: referral.referrerId ?? undefined,
      createdAt: referral.createdAt,
      updatedAt: referral.updatedAt,
    };
  }

  @TraceDecorator()
  @MetricsDecorator()
  @LogDecorator({
    args: (a) => ({
      userWallet: a[0].userWallet,
      limit: a[0].limit,
      offset: a[0].offset,
    }),
  })
  async getProtocolFees(params: {
    filter?: Record<string, any>;
    sort?: { [key: string]: SortOrder };
    limit?: number;
    offset?: number;
  }) {
    setSpanAttributes({});

    const fees = await this.protocolFeesRepository.findAll(
      params.filter,
      params.sort,
      params.limit,
      params.offset,
    );

    return fees.map((fee) => this.mapProtocolFees(fee));
  }

  @TraceDecorator()
  @MetricsDecorator()
  @LogDecorator({
    args: (a) => ({
      userWallet: a[0].userWallet,
      userId: a[0].userId,
      limit: a[0].limit,
      offset: a[0].offset,
    }),
  })
  async getReferrals(params: {
    filter?: Record<string, any>;
    sort?: { [key: string]: SortOrder };
    limit?: number;
    offset?: number;
  }) {
    setSpanAttributes({});

    const referrals = await this.referralRepository.findAll(
      params.filter,
      params.sort,
      params.limit,
      params.offset,
    );

    return referrals.map((referral) => this.mapReferral(referral));
  }

  @TraceDecorator()
  @MetricsDecorator()
  @LogDecorator({
    args: (a) => ({
      referrerWallet: a[0].referrerWallet,
      referrerId: a[0].referrerId,
      chainId: a[0].chainId,
      tokenAddress: a[0].tokenAddress,
      amount: a[0].amount,
    }),
  })
  async createReferrerWithdrawTask(params: {
    referrerWallet: string;
    referrerId: string;
    chainId: string;
    tokenAddress: string;
    amount: string;
  }) {
    setSpanAttributes({
      wallet: params.referrerWallet,
      userId: params.referrerId,
      chainId: params.chainId,
    });

    if (!this.isChainIdSupported(params.chainId)) {
      throw new AppError({
        message: `Chain ID ${params.chainId} is not supported`,
        statusCode: 403,
        code: 'NOT_ALLOWED',
      });
    }

    const now = Math.floor(Date.now() / 1000);
    const referrerWallet = params.referrerWallet.toLowerCase();
    const tokenAddress = params.tokenAddress.toLowerCase();

    const balance = await this.referrerBalanceRepository.findByReferrerAndToken(
      referrerWallet,
      params.referrerId,
      params.chainId,
      tokenAddress,
    );

    if (!balance) {
      throw new AppError({
        message: 'No referral rewards found for this token',
        statusCode: 403,
        code: 'NOT_ALLOWED',
      });
    }

    const totalReward = balance.totalRewardAmount?.toString() || '0';
    const totalWithdrawn = balance.totalWithdrawnAmount?.toString() || '0';
    const availableAmount = (BigInt(totalReward) - BigInt(totalWithdrawn)).toString();

    if (BigInt(availableAmount) <= 0) {
      throw new AppError({
        message: 'No rewards available for withdrawal',
        statusCode: 403,
        code: 'NOT_ALLOWED',
      });
    }

    if (BigInt(params.amount) > BigInt(availableAmount)) {
      throw new AppError({
        message: `Requested amount exceeds available rewards. Available: ${availableAmount}`,
        statusCode: 403,
        code: 'NOT_ALLOWED',
      });
    }

    const expired = now + 60 * 10;
    const cooldown = now + 60 * 60 * 24 * 30;

    const acquired = await this.referrerBalanceRepository.acquireWithdrawTask(
      referrerWallet,
      params.referrerId,
      params.chainId,
      tokenAddress,
      now,
      cooldown,
    );

    if (!acquired) {
      throw new AppError({
        message: 'Cooldown period active',
        statusCode: 403,
        code: 'NOT_ALLOWED',
      });
    }

    const network = this.getNetworkConfig(params.chainId);

    const messageHash = this.generateWithdrawMessageHash(
      params.chainId,
      network.referralTreasuryAddress,
      referrerWallet,
      tokenAddress,
      params.amount,
      expired,
    );

    let taskResponse: Awaited<ReturnType<typeof this.signersManagerClient.createSignatureTask.post>>;

    try {
      taskResponse = await this.signersManagerClient.createSignatureTask.post({
        ownerId: params.referrerId,
        ownerType: 'user',
        hash: messageHash,
        expired,
        requiredSignatures: 3,
      });
    } catch (error) {
      await this.referrerBalanceRepository.releaseWithdrawTask(
        referrerWallet,
        params.referrerId,
        params.chainId,
        tokenAddress,
      );
      throw error;
    }

    if (taskResponse.error) {
      await this.referrerBalanceRepository.releaseWithdrawTask(
        referrerWallet,
        params.referrerId,
        params.chainId,
        tokenAddress,
      );
      throw taskResponse.error;
    }

    const balanceRecord = await this.referrerBalanceRepository.setWithdrawTask(
      referrerWallet,
      params.referrerId,
      params.chainId,
      tokenAddress,
      { taskId: taskResponse.data.id, taskAmount: params.amount, taskExpiredAt: expired, taskCooldown: cooldown },
    );

    return this.mapReferrerBalance(balanceRecord);
  }

  private generateWithdrawMessageHash(
    chainId: string,
    referralTreasuryAddress: string,
    referrerWallet: string,
    tokenAddress: string,
    amount: string,
    expired: number,
  ): string {
    const innerHash = ethers.solidityPackedKeccak256(
      ['uint256', 'address', 'address', 'string', 'address', 'uint256', 'uint256'],
      [
        BigInt(chainId),
        ethers.getAddress(referralTreasuryAddress),
        ethers.getAddress(referrerWallet),
        'withdraw',
        ethers.getAddress(tokenAddress),
        BigInt(amount),
        BigInt(expired),
      ],
    );

    return innerHash;
  }

  @TraceDecorator()
  @MetricsDecorator()
  @LogDecorator({
    args: (a) => ({
      referrerWallet: a[0].referrerWallet,
      limit: a[0].limit,
      offset: a[0].offset,
    }),
  })
  async getReferrerBalances(params: {
    filter?: Record<string, any>;
    sort?: { [key: string]: SortOrder };
    limit?: number;
    offset?: number;
  }) {
    setSpanAttributes({});

    const balances = await this.referrerBalanceRepository.findAll(
      params.filter,
      params.sort,
      params.limit,
      params.offset,
    );

    return balances.map((balance) => this.mapReferrerBalance(balance));
  }

  @TraceDecorator()
  @MetricsDecorator()
  @LogDecorator({
    args: (a) => ({
      userWallet: a[0].userWallet,
      userId: a[0].userId,
      limit: a[0].limit,
      offset: a[0].offset,
    }),
  })
  async getReferrerRewards(params: {
    filter?: Record<string, any>;
    sort?: { [key: string]: SortOrder };
    limit?: number;
    offset?: number;
  }) {
    setSpanAttributes({});

    const rewards = await this.referrerRewardRepository.findAll(
      params.filter,
      params.sort,
      params.limit,
      params.offset,
    );

    return rewards.map((reward) => this.mapReferrerReward(reward));
  }

  @TraceDecorator()
  @MetricsDecorator()
  @LogDecorator({
    args: (a) => ({
      userWallet: a[0].userWallet,
    }),
  })
  async getReferrerWithdrawals(params: {
    filter?: Record<string, any>;
    sort?: { [key: string]: SortOrder };
    limit?: number;
    offset?: number;
  }) {
    setSpanAttributes({});

    const withdrawals = await this.referrerWithdrawalRepository.findAll(
      params.filter,
      params.sort,
      params.limit,
      params.offset,
    );

    return withdrawals.map((withdrawal) => this.mapReferrerWithdrawal(withdrawal));
  }

  @TraceDecorator()
  @MetricsDecorator()
  @LogDecorator({
    args: (a) => ({
      userWallet: a[0].userWallet,
    }),
  })
  async getUserFees(params: { userWallet: string; chainId: string; feesTokenAddress: string }) {
    const userWallet = params.userWallet.toLowerCase();
    const feesTokenAddress = params.feesTokenAddress.toLowerCase();
    setSpanAttributes({ wallet: userWallet, chainId: params.chainId });

    const fees = await this.userFeesRepository.findByWalletAndToken(userWallet, params.chainId, feesTokenAddress);
    const totalProtocolFees = fees?.totalProtocolFees?.toString() || '0';

    return this.mapUserFees(userWallet, params.chainId, feesTokenAddress, totalProtocolFees);
  }

  private mapUserFees(userWallet: string, chainId: string, feesTokenAddress: string, totalProtocolFees: string) {
    const total = BigInt(totalProtocolFees);
    const tokenDecimals = this.feeTokenDecimals[chainId]?.[feesTokenAddress];

    if (tokenDecimals === undefined) {
      throw new AppError({
        message: `Fee token ${feesTokenAddress} is not configured for chain ID ${chainId}`,
        statusCode: 400,
        code: 'UNSUPPORTED_FEE_TOKEN',
      });
    }

    const decimals = BigInt(tokenDecimals);

    let createRWAFee = '1000';
    let createPoolFeeRatio = '1000';

    if (total >= 100n * 10n ** decimals) {
      createRWAFee = '550';
      createPoolFeeRatio = '550';
    }
    if (total >= 1000n * 10n ** decimals) {
      createRWAFee = '100';
      createPoolFeeRatio = '100';
    }

    return { userWallet, chainId, feesTokenAddress, totalProtocolFees, createRWAFee, createPoolFeeRatio };
  }

  private mapReferrerBalance(balance: IReferrerBalanceEntity) {
    return {
      id: balance._id.toString(),
      referrerWallet: balance.referrerWallet,
      referrerId: balance.referrerId,
      chainId: balance.chainId,
      tokenAddress: balance.tokenAddress,
      totalRewardAmount: balance.totalRewardAmount?.toString() || '0',
      totalWithdrawnAmount: balance.totalWithdrawnAmount?.toString() || '0',
      taskId: balance.taskId ?? undefined,
      taskAmount: balance.taskAmount ?? undefined,
      taskExpiredAt: balance.taskExpiredAt ?? undefined,
      taskCooldown: balance.taskCooldown ?? undefined,
      createdAt: balance.createdAt,
      updatedAt: balance.updatedAt,
    };
  }

  private mapReferrerReward(reward: IReferrerRewardEntity) {
    return {
      id: reward._id.toString(),
      referrerWallet: reward.referrerWallet,
      referrerId: reward.referrerId,
      referralWallet: reward.referralWallet,
      chainId: reward.chainId,
      tokenAddress: reward.tokenAddress,
      amount: reward.amount?.toString() || '0',
      transactionHash: reward.transactionHash,
      logIndex: reward.logIndex,
      blockNumber: reward.blockNumber,
      createdAt: reward.createdAt,
      updatedAt: reward.updatedAt,
    };
  }

  private mapReferrerWithdrawal(withdrawal: IReferrerWithdrawalEntity) {
    return {
      id: withdrawal._id.toString(),
      referrerWallet: withdrawal.referrerWallet,
      referrerId: withdrawal.referrerId,
      chainId: withdrawal.chainId,
      tokenAddress: withdrawal.tokenAddress,
      amount: withdrawal.amount?.toString() || '0',
      transactionHash: withdrawal.transactionHash,
      logIndex: withdrawal.logIndex,
      blockNumber: withdrawal.blockNumber,
      createdAt: withdrawal.createdAt,
      updatedAt: withdrawal.updatedAt,
    };
  }
}
