/**
 * In-memory fake of DaoService for blockchain-events tests.
 *
 * Консьюмер только передаёт события в сервис, поэтому его тесты подменяют
 * DaoService этим фейком: каждый process* метод обёрнут в mock().
 */
import { mock } from 'bun:test';

export function createFakeDaoService() {
  return {
    processPlatformTokenTransfer: mock(
      async (_event: unknown, commitInbox: () => Promise<void>): Promise<void> => {
        await commitInbox();
      },
    ),
    processTokensStaked: mock(async (_event: unknown, commitInbox: () => Promise<void>): Promise<void> => {
      await commitInbox();
    }),
    processTokensUnstaked: mock(async (_event: unknown, commitInbox: () => Promise<void>): Promise<void> => {
      await commitInbox();
    }),
    processTokensLocked: mock(async (_event: unknown, commitInbox: () => Promise<void>): Promise<void> => {
      await commitInbox();
    }),
    processProposalCreated: mock(async (_event: unknown, commitInbox: () => Promise<void>): Promise<void> => {
      await commitInbox();
    }),
    processProposalExecuted: mock(async (_event: unknown, commitInbox: () => Promise<void>): Promise<void> => {
      await commitInbox();
    }),
    processProposalCancelled: mock(async (_event: unknown, commitInbox: () => Promise<void>): Promise<void> => {
      await commitInbox();
    }),
    processVoteCast: mock(async (_event: unknown, commitInbox: () => Promise<void>): Promise<void> => {
      await commitInbox();
    }),
    processTransactionQueued: mock(async (_event: unknown, commitInbox: () => Promise<void>): Promise<void> => {
      await commitInbox();
    }),
    processTransactionExecuted: mock(async (_event: unknown, commitInbox: () => Promise<void>): Promise<void> => {
      await commitInbox();
    }),
    processTransactionCancelled: mock(async (_event: unknown, commitInbox: () => Promise<void>): Promise<void> => {
      await commitInbox();
    }),
    processTreasuryWithdrawal: mock(async (_event: unknown, commitInbox: () => Promise<void>): Promise<void> => {
      await commitInbox();
    }),
    processRoundOpened: mock(async (_event: unknown, commitInbox: () => Promise<void>): Promise<void> => {
      await commitInbox();
    }),
    processRoundClaimed: mock(async (_event: unknown, commitInbox: () => Promise<void>): Promise<void> => {
      await commitInbox();
    }),
    processRoundStopped: mock(async (_event: unknown, commitInbox: () => Promise<void>): Promise<void> => {
      await commitInbox();
    }),
  };
}

export type FakeDaoService = ReturnType<typeof createFakeDaoService>;
