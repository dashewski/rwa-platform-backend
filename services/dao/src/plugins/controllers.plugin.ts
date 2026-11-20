import { Elysia } from 'elysia';
import { getDaoUsersController } from '../controllers/getDaoUsers.controller';
import { getPlatformTokenTransfersController } from '../controllers/getPlatformTokenTransfers.controller';
import { getStakingHistoryController } from '../controllers/getStakingHistory.controller';
import { getProposalsController } from '../controllers/getProposals.controller';
import { getProposalVotesController } from '../controllers/getProposalVotes.controller';
import { getTimelockTasksController } from '../controllers/getTimelockTasks.controller';
import { getTreasuryWithdrawalsController } from '../controllers/getTreasuryWithdrawals.controller';
import { getTreasuryRewardsRoundsController } from '../controllers/getTreasuryRewardsRounds.controller';
import { getTreasuryRewardsRoundClaimsController } from '../controllers/getTreasuryRewardsRoundClaims.controller';
import type { ServicesPlugin } from './services.plugin';
import { withTraceSync } from '@shared/monitoring/src/tracing';

export const createControllersPlugin = (servicesPlugin: ServicesPlugin) => {
  const getDaoUsersCtrl = withTraceSync('dao.init.controllers.get_dao_users', () =>
    getDaoUsersController(servicesPlugin),
  );

  const getPlatformTokenTransfersCtrl = withTraceSync(
    'dao.init.controllers.get_platform_token_transfers',
    () => getPlatformTokenTransfersController(servicesPlugin),
  );

  const getStakingHistoryCtrl = withTraceSync('dao.init.controllers.get_staking_history', () =>
    getStakingHistoryController(servicesPlugin),
  );

  const getProposalsCtrl = withTraceSync('dao.init.controllers.get_proposals', () =>
    getProposalsController(servicesPlugin),
  );

  const getProposalVotesCtrl = withTraceSync('dao.init.controllers.get_proposal_votes', () =>
    getProposalVotesController(servicesPlugin),
  );

  const getTimelockTasksCtrl = withTraceSync('dao.init.controllers.get_timelock_tasks', () =>
    getTimelockTasksController(servicesPlugin),
  );

  const getTreasuryWithdrawalsCtrl = withTraceSync('dao.init.controllers.get_treasury_withdrawals', () =>
    getTreasuryWithdrawalsController(servicesPlugin),
  );

  const getTreasuryRewardsRoundsCtrl = withTraceSync('dao.init.controllers.get_treasury_rewards_rounds', () =>
    getTreasuryRewardsRoundsController(servicesPlugin),
  );

  const getTreasuryRewardsRoundClaimsCtrl = withTraceSync(
    'dao.init.controllers.get_treasury_rewards_round_claims',
    () => getTreasuryRewardsRoundClaimsController(servicesPlugin),
  );

  const plugin = withTraceSync('dao.init.controllers.plugin', () =>
    new Elysia({ name: 'Controllers' })
      .use(getDaoUsersCtrl)
      .use(getPlatformTokenTransfersCtrl)
      .use(getStakingHistoryCtrl)
      .use(getProposalsCtrl)
      .use(getProposalVotesCtrl)
      .use(getTimelockTasksCtrl)
      .use(getTreasuryWithdrawalsCtrl)
      .use(getTreasuryRewardsRoundsCtrl)
      .use(getTreasuryRewardsRoundClaimsCtrl),
  );

  return plugin;
};

export type ControllersPlugin = ReturnType<typeof createControllersPlugin>;
