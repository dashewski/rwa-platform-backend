import type { RabbitMQClient } from '../clients/rabbitmq.client';
import { BaseInboxConsumerDaemon } from '@shared/inbox-consumer';
import type { InboxConsumerService } from '@shared/inbox-consumer';
import type { ValidationService } from '../services/validation.service';

export class InboxConsumerDaemon extends BaseInboxConsumerDaemon {
  constructor(
    rabbitClient: RabbitMQClient,
    consumerService: InboxConsumerService,
    private readonly validationService: ValidationService,
  ) {
    super(rabbitClient, consumerService, {
      [rabbitClient.getValidationRequestsQueue()]: {
        prefetch: 5,
        isSync: false,
        handlers: {
          task: async (request, commitInbox) => {
            await this.validationService.validate(request, commitInbox);
          },
        },
      },
    });
  }
}
