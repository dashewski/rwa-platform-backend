/**
 * Contract test for the dao client: bindings, queue policy and the inbox
 * routing table must describe the same set of events. Ни брокера, ни базы.
 */
import { describe, expect, test } from 'bun:test';
import { RabbitMQClient } from '../src/clients/rabbitmq.client';
import { InboxConsumerDaemon } from '../src/daemons/inboxConsumer.daemon';

type RoutingEntry = { prefetch: number; isSync: boolean; handlers: Record<string, unknown> };

const client = new RabbitMQClient('amqp://guest:***@localhost:5672', ['97']);
const topology = client.getTopologyDefinition();
const daemon = new InboxConsumerDaemon(client as never, {} as never, {} as never);
const routing = (daemon as unknown as { eventRouting: Record<string, RoutingEntry> }).eventRouting;

const QUEUE = 'blockchain.97.events.dao';

describe('dao RabbitMQ topology', () => {
  test('consumes a single queue of the blockchain events exchange', () => {
    expect(Object.keys(topology.queues)).toEqual([QUEUE]);
    expect(topology.exchanges).toEqual({
      'blockchain.97.events': {
        type: 'direct',
        options: { durable: true },
        allowUnrouted: true,
      },
    });
  });

  test('every routed event is bound and nothing else is bound', () => {
    const bindings = [...topology.queues[QUEUE].bindings['blockchain.97.events']].sort();

    expect(bindings as string[]).toEqual(Object.keys(routing[QUEUE].handlers).sort());
  });

  test('the queue binds exactly the 15 token/staking/governance/timelock/treasury events', () => {
    expect(topology.queues[QUEUE].bindings['blockchain.97.events']).toEqual([
      'PlatformToken_Transfer',
      'DaoStaking_TokensStaked',
      'DaoStaking_TokensUnstaked',
      'DaoStaking_TokensLocked',
      'Governance_ProposalCreated',
      'Governance_ProposalExecuted',
      'Governance_ProposalCancelled',
      'Governance_VoteCast',
      'Timelock_TransactionQueued',
      'Timelock_TransactionExecuted',
      'Timelock_TransactionCancelled',
      'Treasury_Withdrawal',
      'Treasury_RoundOpened',
      'Treasury_RoundClaimed',
      'Treasury_RoundStopped',
    ]);
  });

  test('the queue is serialized and retries forever', () => {
    expect(routing[QUEUE]).toMatchObject({ prefetch: 1, isSync: true });
    expect(topology.queues[QUEUE]).toMatchObject({
      deferAfterAttempts: Number.POSITIVE_INFINITY,
      parkAfterCycles: Number.POSITIVE_INFINITY,
    });
  });

  test('the queue name matches the service name', () => {
    expect(QUEUE).toBe('blockchain.97.events.dao');
    expect(client.getBlockchainEventsExchange('97')).toBe('blockchain.97.events');
  });
});
