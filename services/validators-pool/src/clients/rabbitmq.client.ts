import { BaseRabbitMQClient } from '@shared/rabbitmq/src/baseRabbitmq.client';

export class RabbitMQClient extends BaseRabbitMQClient {
  constructor(uri: string) {
    super(uri, 'validators-pool');
  }

  getValidationExchange() {
    return 'validate.exchange';
  }

  getValidationRequestsQueue() {
    return 'validate.requests';
  }

  getValidationResponsesQueue() {
    return 'validate.responses';
  }

  getTopologyDefinition() {
    return {
      exchanges: {
        [this.getValidationExchange()]: {
          type: 'direct' as const,
          options: { durable: true },
          allowUnrouted: false,
        },
      },
      queues: {
        [this.getValidationRequestsQueue()]: {
          options: { durable: true },
          deferAfterAttempts: 3,
          parkAfterCycles: 3,
          bindings: {
            [this.getValidationExchange()]: ['create'],
          },
        },
        [this.getValidationResponsesQueue()]: {
          options: { durable: true },
          deferAfterAttempts: 3,
          parkAfterCycles: 3,
          bindings: {
            [this.getValidationExchange()]: ['response'],
          },
        },
      },
    };
  }
}
