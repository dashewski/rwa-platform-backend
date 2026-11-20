import mongoose from 'mongoose';
import { AppError } from '@shared/errors/app-errors';
import { TraceDecorator } from '@shared/monitoring/src/traceDecorator';
import { MetricsDecorator } from '@shared/monitoring/src/metricsDecorator';
import { LogDecorator } from '@shared/monitoring/src/logDecorator';
import { setSpanAttributes } from '@shared/monitoring/src/tracing';
import type { OutboxPublisherService } from '@shared/outbox-publisher';
import type { RabbitMQClient } from '../clients/rabbitmq.client';
import { ValidationTaskRepository } from '../repositories/validationTask.repository';
import { ValidationSignatureRepository } from '../repositories/validationSignature.repository';

export class ValidationTasksService {
  constructor(
    private readonly validationTaskRepository: ValidationTaskRepository,
    private readonly validationSignatureRepository: ValidationSignatureRepository,
    private readonly outboxPublisher: OutboxPublisherService<RabbitMQClient>,
  ) {
    mongoose.set('transactionAsyncLocalStorage', true);
  }

  @TraceDecorator()
  @MetricsDecorator()
  @LogDecorator({
    args: (a) => ({ method: a[0].method, target: a[0].target }),
  })
  async createTask(data: {
    method: string;
    target: string;
    ownerId: string;
    ownerType: string;
    requiredSignatures: number;
    expired: number;
  }) {
    setSpanAttributes({
      entityId: data.target,
      entityType: data.ownerType,
      method: data.method,
    });

    const active = await this.validationTaskRepository.findActive(data.method, data.target);

    if (active) {
      throw new AppError({
        message: `Validation task for ${data.method} ${data.target} is already active`,
        statusCode: 429,
        code: 'VALIDATION_TASK_ACTIVE',
      });
    }

    let taskId = '';

    try {
      await mongoose.connection.transaction(async () => {
        const task = await this.validationTaskRepository.create(data);

        taskId = task._id.toString();

        await this.outboxPublisher.publish(
          this.outboxPublisher.rabbitClient.getValidationExchange(),
          'task',
          {
            taskId,
            method: data.method,
            target: data.target,
            expired: data.expired,
          },
          taskId,
        );
      });
    } catch (error) {
      if ((error as { code?: number }).code === 11000) {
        throw new AppError({
          message: `Validation task for ${data.method} ${data.target} already exists`,
          statusCode: 429,
          code: 'VALIDATION_TASK_ACTIVE',
        });
      }

      throw error;
    }

    const task = await this.validationTaskRepository.findById(taskId);

    return this.mapTask(task, []);
  }

  @TraceDecorator()
  @MetricsDecorator()
  @LogDecorator({
    args: (a) => ({ taskId: a[0].taskId, validator: a[0].validator }),
  })
  async addSignature(
    data: { taskId: string; validator: string; hash: string; signature: string },
    commitInbox: () => Promise<void>,
  ) {
    setSpanAttributes({
      taskId: data.taskId,
      validator: data.validator,
    });

    await mongoose.connection.transaction(async () => {
      await this.validationSignatureRepository.create({
        taskId: data.taskId,
        validator: data.validator,
        hash: data.hash,
        signature: data.signature,
      });

      await commitInbox();
    });
  }

  @TraceDecorator()
  @MetricsDecorator()
  @LogDecorator({
    args: (a) => ({ taskId: a[0] }),
  })
  async getTask(taskId: string) {
    setSpanAttributes({ taskId });

    const task = await this.validationTaskRepository.findById(taskId);
    const signatures = await this.validationSignatureRepository.findByTaskId(taskId);

    return this.mapTask(task, signatures);
  }

  private mapTask(
    task: { _id: unknown; method: string; target: string; ownerId: string; ownerType: string; requiredSignatures: number; expired: number },
    signatures: Array<{ validator: string; hash: string; signature: string }>,
  ) {
    return {
      id: String(task._id),
      method: task.method,
      target: task.target,
      ownerId: task.ownerId,
      ownerType: task.ownerType,
      requiredSignatures: task.requiredSignatures,
      expired: task.expired,
      completed: task.requiredSignatures <= signatures.length,
      signatures: signatures.map((signature) => ({
        validator: signature.validator,
        hash: signature.hash,
        signature: signature.signature,
      })),
    };
  }
}
