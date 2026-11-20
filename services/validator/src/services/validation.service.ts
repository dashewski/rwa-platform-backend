import { ethers, Wallet } from 'ethers';
import mongoose from 'mongoose';
import { AppError } from '@shared/errors/app-errors';
import { TraceDecorator } from '@shared/monitoring/src/traceDecorator';
import { MetricsDecorator } from '@shared/monitoring/src/metricsDecorator';
import { LogDecorator } from '@shared/monitoring/src/logDecorator';
import { setSpanAttributes } from '@shared/monitoring/src/tracing';
import type { OutboxPublisherService } from '@shared/outbox-publisher';
import type { RabbitMQClient } from '../clients/rabbitmq.client';
import type { EdenClient, LoyaltyClient } from '../clients/eden.client';
import type { ValidationRecordRepository } from '../repositories/validationRecord.repository';

export class ValidationService {
  private readonly wallet: Wallet;

  constructor(
    private readonly validationRecordRepository: ValidationRecordRepository,
    private readonly outboxPublisher: OutboxPublisherService<RabbitMQClient>,
    private readonly rwaClient: EdenClient,
    private readonly loyaltyClient: LoyaltyClient,
    private readonly networks: Array<{ chainId: string; factoryAddress: string }>,
    private readonly referralTreasuries: Array<{ chainId: string; referralTreasuryAddress: string }>,
    privateKey: string,
  ) {
    mongoose.set('transactionAsyncLocalStorage', true);
    this.wallet = new Wallet(privateKey);
  }

  @TraceDecorator()
  @MetricsDecorator()
  @LogDecorator({
    args: (a) => ({ taskId: a[0].taskId, method: a[0].method, target: a[0].target }),
  })
  async validate(
    task: {
      taskId: string;
      method: string;
      target: string;
      expired: number;
    },
    commitInbox: () => Promise<void>,
  ) {
    setSpanAttributes({
      taskId: task.taskId,
      method: task.method,
      entityId: task.target,
      wallet: this.wallet.address,
    });

    const now = Math.floor(Date.now() / 1000);

    if (task.expired < now) {
      throw new AppError({ message: 'Task expired', statusCode: 410, code: 'EXPIRED' });
    }

    // Задача несёт только метод и цель. Всё остальное сервис берёт сам из rwa,
    // заодно сверяя, что rwa всё ещё держит именно эту задачу.
    const hash = await this.buildMessageHash(task.taskId, task.method, task.target, task.expired);

    const signature = await this.wallet.signMessage(ethers.getBytes(hash));

    let record: Awaited<ReturnType<ValidationRecordRepository['create']>> | undefined;

    await mongoose.connection.transaction(async () => {
      record = await this.validationRecordRepository.create({
        taskId: task.taskId,
        method: task.method,
        target: task.target,
        validator: this.wallet.address,
        hash,
        signature,
      });

      await this.outboxPublisher.publish(
        this.outboxPublisher.rabbitClient.getValidationExchange(),
        'response',
        { taskId: task.taskId, validator: this.wallet.address, hash, signature },
        `${task.taskId}:${this.wallet.address}`,
      );

      await commitInbox();
    });

    return record;
  }

  getValidatorAddress(): string {
    return this.wallet.address;
  }

  private async buildMessageHash(
    taskId: string,
    method: string,
    target: string,
    expired: number,
  ): Promise<string> {
    if (method === 'DEPLOY_BUSINESS') return this.buildBusinessHash(taskId, target, expired);
    if (method === 'DEPLOY_POOL') return this.buildPoolHash(taskId, target, expired);
    if (method === 'REFERRER_WITHDRAW') return this.buildReferrerWithdrawHash(taskId, target, expired);

    throw new AppError({
      message: `Unsupported validation method ${method}`,
      statusCode: 400,
      code: 'UNSUPPORTED_METHOD',
    });
  }

  /**
   * preimage withdraw, повторяет ReferralTreasury.withdraw (contracts/platform/ReferralTreasury.sol).
   * target — id записи referrerBalance в loyalty, а не taskId: запись существует
   * до создания задачи, поэтому поиск по нему не гоняется с записью taskId.
   */
  private async buildReferrerWithdrawHash(taskId: string, target: string, expired: number): Promise<string> {
    const response = await this.loyaltyClient.getReferrerBalances.post({
      filter: { _id: target },
    });

    if (response.error) throw response.error;

    const [balance] = response.data;

    if (!balance) {
      throw new AppError({
        message: `No referrer balance holds task ${taskId}`,
        statusCode: 404,
        code: 'NOT_FOUND',
      });
    }

    if (balance.taskId !== taskId) {
      throw new AppError({
        message: `Task ${taskId} is not the one the entity currently holds`,
        statusCode: 409,
        code: 'TASK_NOT_CURRENT',
      });
    }

    if (!balance.taskAmount) {
      throw new AppError({
        message: 'The withdraw amount was not frozen with the task',
        statusCode: 422,
        code: 'INTENT_INCOMPLETE',
      });
    }

    const { referralTreasuryAddress } = this.findReferralTreasury(balance.chainId);

    return ethers.solidityPackedKeccak256(
      ['uint256', 'address', 'address', 'string', 'address', 'uint256', 'uint256'],
      [
        BigInt(balance.chainId),
        ethers.getAddress(referralTreasuryAddress),
        ethers.getAddress(this.requireField(balance.referrerWallet, 'referrerWallet')),
        'withdraw',
        ethers.getAddress(balance.tokenAddress),
        BigInt(this.requireField(balance.taskAmount, 'taskAmount')),
        BigInt(expired),
      ],
    );
  }

  /**
   * preimage deployRWA, повторяет Factory.deployRWA (contracts/rwa/Factory.sol).
   * Все поля, кроме expired, берутся из сущности бизнеса в rwa.
   */
  private async buildBusinessHash(taskId: string, target: string, expired: number): Promise<string> {
    const response = await this.rwaClient.getBusiness.post({ id: target });

    if (response.error) throw response.error;

    const business = response.data;

    this.assertTaskIsCurrent(taskId, business.approvalSignaturesTaskId);

    const { factoryAddress } = this.findNetwork(business.chainId);

    const innerHash = ethers.solidityPackedKeccak256(
      ['uint256', 'address', 'address', 'string', 'address', 'uint256', 'string', 'string', 'string', 'address', 'uint256'],
      [
        BigInt(business.chainId),
        ethers.getAddress(factoryAddress),
        ethers.getAddress(this.requireField(business.deployerWallet, 'deployerWallet')),
        'deployRWA',
        ethers.getAddress(this.requireField(business.deployFeeToken, 'deployFeeToken')),
        BigInt(this.requireField(business.createRWAFee, 'createRWAFee')),
        business.id,
        business.ownerId,
        business.ownerType,
        ethers.getAddress(this.requireField(business.ownerWallet, 'ownerWallet')),
        BigInt(expired),
      ],
    );

    return innerHash;
  }

  /**
   * preimage deployPool, повторяет Factory.deployPool (contracts/rwa/Factory.sol).
   * Все поля, кроме expired, берутся из сущности пула в rwa.
   */
  private async buildPoolHash(taskId: string, target: string, expired: number): Promise<string> {
    const response = await this.rwaClient.getPool.post({ id: target });

    if (response.error) throw response.error;

    const pool = response.data;

    this.assertTaskIsCurrent(taskId, pool.approvalSignaturesTaskId);

    const { factoryAddress } = this.findNetwork(pool.chainId);

    const innerHash = ethers.solidityPackedKeccak256(
      [
        'uint256',
        'address',
        'address',
        'string',
        'address',
        'uint256',
        'string',
        'address',
        'uint256',
        'uint256',
        'uint256',
        'uint256',
        'uint256',
        'uint256',
        'uint256',
        'uint256',
        'uint256',
        'bool',
        'bool',
        'bool',
        'bool',
        'uint256[]',
        'uint256[]',
        'uint256[]',
        'uint256[]',
        'uint256',
      ],
      [
        BigInt(pool.chainId),
        ethers.getAddress(factoryAddress),
        ethers.getAddress(this.requireField(pool.deployerWallet, 'deployerWallet')),
        'deployPool',
        ethers.getAddress(this.requireField(pool.holdToken, 'holdToken')),
        BigInt(this.requireField(pool.createPoolFeeRatio, 'createPoolFeeRatio')),
        pool.id,
        ethers.getAddress(pool.rwaAddress),
        BigInt(this.requireField(pool.expectedHoldAmount, 'expectedHoldAmount')),
        BigInt(this.requireField(pool.expectedRwaAmount, 'expectedRwaAmount')),
        BigInt(this.requireField(pool.priceImpactPercent, 'priceImpactPercent')),
        BigInt(this.requireField(pool.rewardPercent, 'rewardPercent')),
        BigInt(this.requireField(pool.entryPeriodStart, 'entryPeriodStart')),
        BigInt(this.requireField(pool.entryPeriodExpired, 'entryPeriodExpired')),
        BigInt(this.requireField(pool.completionPeriodExpired, 'completionPeriodExpired')),
        BigInt(this.requireField(pool.entryFeePercent, 'entryFeePercent')),
        BigInt(this.requireField(pool.exitFeePercent, 'exitFeePercent')),
        pool.fixedSell,
        pool.allowEntryBurn,
        pool.awaitCompletionExpired,
        pool.floatingOutTranchesTimestamps,
        pool.outgoingTranches.map((tranche) => BigInt(tranche.amount)),
        pool.outgoingTranches.map((tranche) => BigInt(tranche.timestamp)),
        pool.incomingTranches.map((tranche) => BigInt(tranche.amount)),
        pool.incomingTranches.map((tranche) => BigInt(tranche.expiredAt)),
        BigInt(expired),
      ],
    );

    return innerHash;
  }

  private requireField<T>(value: T | undefined | null, field: string): T {
    if (value === undefined || value === null || value === '') {
      throw new AppError({
        message: `Entity field ${field} is empty, the intent cannot be signed`,
        statusCode: 422,
        code: 'INTENT_INCOMPLETE',
      });
    }

    return value;
  }

  private assertTaskIsCurrent(taskId: string, currentTaskId?: string) {
    if (currentTaskId === taskId) return;

    throw new AppError({
      message: `Task ${taskId} is not the one the entity currently holds`,
      statusCode: 409,
      code: 'TASK_NOT_CURRENT',
    });
  }

  private findReferralTreasury(chainId: string) {
    const treasury = this.referralTreasuries.find((item) => item.chainId === chainId);

    if (!treasury) {
      throw new AppError({
        message: `Referral treasury configuration not found for chain ID ${chainId}`,
        statusCode: 404,
        code: 'NOT_FOUND',
      });
    }

    return treasury;
  }

  private findNetwork(chainId: string) {
    const network = this.networks.find((item) => item.chainId === chainId);

    if (!network) {
      throw new AppError({
        message: `Network configuration not found for chain ID ${chainId}`,
        statusCode: 404,
        code: 'NOT_FOUND',
      });
    }

    return network;
  }
}
