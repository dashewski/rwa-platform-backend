import type { RabbitMQClient } from '../clients/rabbitmq.client';
import { BaseInboxConsumerDaemon } from '@shared/inbox-consumer';
import type { InboxConsumerService } from '@shared/inbox-consumer';
import type { ValidationTasksService } from '../services/validationTasks.service';

export class InboxConsumerDaemon extends BaseInboxConsumerDaemon {
  constructor(
    rabbitClient: RabbitMQClient,
    consumerService: InboxConsumerService,
    private readonly validationTasksService: ValidationTasksService,
  ) {
    super(rabbitClient, consumerService, {
      [rabbitClient.getValidationRequestsQueue()]: {
        prefetch: 5,
        isSync: false,
        handlers: {
          create: async (request, commitInbox) => {
            await this.validationTasksService.createTask(request, commitInbox);
          },
        },
      },
      [rabbitClient.getValidationResponsesQueue()]: {
        prefetch: 5,
        isSync: false,
        handlers: {
          response: async (response, commitInbox) => {
            await this.validationTasksService.addSignature(response, commitInbox);
          },
        },
      },
    });
  }
}
