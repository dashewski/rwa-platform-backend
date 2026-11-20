import type { RabbitMQClient } from '../clients/rabbitmq.client';
import { BaseInboxConsumerDaemon } from '@shared/inbox-consumer';
import type { InboxConsumerService } from '@shared/inbox-consumer';
import type { DaoService } from '../services/dao.service';

export class InboxConsumerDaemon extends BaseInboxConsumerDaemon {
  constructor(rabbitClient: RabbitMQClient, consumerService: InboxConsumerService, daoService: DaoService) {
    super(
      rabbitClient,
      consumerService,
      Object.fromEntries(
        rabbitClient.getBlockchainEventsQueues().map((queue) => [
          queue,
          {
            prefetch: 1,
            isSync: true,
            handlers: {
              PlatformToken_Transfer: async (event, commitInbox) => {
                await daoService.processPlatformTokenTransfer(event, commitInbox);
              },
              DaoStaking_TokensStaked: async (event, commitInbox) => {
                await daoService.processTokensStaked(event, commitInbox);
              },
              DaoStaking_TokensUnstaked: async (event, commitInbox) => {
                await daoService.processTokensUnstaked(event, commitInbox);
              },
              DaoStaking_TokensLocked: async (event, commitInbox) => {
                await daoService.processTokensLocked(event, commitInbox);
              },
              Governance_ProposalCreated: async (event, commitInbox) => {
                await daoService.processProposalCreated(event, commitInbox);
              },
              Governance_ProposalExecuted: async (event, commitInbox) => {
                await daoService.processProposalExecuted(event, commitInbox);
              },
              Governance_ProposalCancelled: async (event, commitInbox) => {
                await daoService.processProposalCancelled(event, commitInbox);
              },
              Governance_VoteCast: async (event, commitInbox) => {
                await daoService.processVoteCast(event, commitInbox);
              },
              Timelock_TransactionQueued: async (event, commitInbox) => {
                await daoService.processTransactionQueued(event, commitInbox);
              },
              Timelock_TransactionExecuted: async (event, commitInbox) => {
                await daoService.processTransactionExecuted(event, commitInbox);
              },
              Timelock_TransactionCancelled: async (event, commitInbox) => {
                await daoService.processTransactionCancelled(event, commitInbox);
              },
              Treasury_Withdrawal: async (event, commitInbox) => {
                await daoService.processTreasuryWithdrawal(event, commitInbox);
              },
              Treasury_RoundOpened: async (event, commitInbox) => {
                await daoService.processRoundOpened(event, commitInbox);
              },
              Treasury_RoundClaimed: async (event, commitInbox) => {
                await daoService.processRoundClaimed(event, commitInbox);
              },
              Treasury_RoundStopped: async (event, commitInbox) => {
                await daoService.processRoundStopped(event, commitInbox);
              },
            },
          },
        ]),
      ),
    );
  }
}
