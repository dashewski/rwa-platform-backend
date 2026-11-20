import { BaseRabbitMQClient } from '@shared/rabbitmq/src/baseRabbitmq.client';

export class RabbitMQClient extends BaseRabbitMQClient {
  constructor(uri: string, validatorName: string) {
    super(uri, validatorName);
  }

  getValidationExchange() {
    return 'validate.exchange';
  }

  getValidationRequestsQueue() {
    return `validate.requests.${this.channelName}`;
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
            [this.getValidationExchange()]: ['task'],
          },
        },
      },
    };
  }
}
