import { Elysia } from 'elysia';
import { getProtocolFeesController } from '../controllers/getProtocolFees.controller';
import { getReferralsController } from '../controllers/getReferrals.controller';
import { registerReferralController } from '../controllers/registerReferral.controller';
import { getReferrerBalancesController } from '../controllers/getReferrerBalances.controller';
import { getReferrerRewardsController } from '../controllers/getReferrerRewards.controller';
import { getReferrerWithdrawalsController } from '../controllers/getReferrerWithdrawals.controller';
import { createReferrerWithdrawTaskController } from '../controllers/createReferrerWithdrawTask.controller';
import { getUserFeesController } from '../controllers/getUserFees.controller';
import type { ServicesPlugin } from './services.plugin';
import { withTraceSync } from '@shared/monitoring/src/tracing';

export const createControllersPlugin = (servicesPlugin: ServicesPlugin) => {
  const getProtocolFeesCtrl = withTraceSync('loyalty.init.controllers.get_protocol_fees', () =>
    getProtocolFeesController(servicesPlugin),
  );

  const getReferralsCtrl = withTraceSync('loyalty.init.controllers.get_referrals', () =>
    getReferralsController(servicesPlugin),
  );

  const registerReferralCtrl = withTraceSync('loyalty.init.controllers.register_referral', () =>
    registerReferralController(servicesPlugin),
  );

  const getReferrerBalancesCtrl = withTraceSync('loyalty.init.controllers.get_referrer_balances', () =>
    getReferrerBalancesController(servicesPlugin),
  );

  const getReferrerRewardsCtrl = withTraceSync('loyalty.init.controllers.get_referrer_rewards', () =>
    getReferrerRewardsController(servicesPlugin),
  );

  const getReferrerWithdrawalsCtrl = withTraceSync('loyalty.init.controllers.get_referrer_withdrawals', () =>
    getReferrerWithdrawalsController(servicesPlugin),
  );

  const createReferrerWithdrawTaskCtrl = withTraceSync('loyalty.init.controllers.create_referrer_withdraw_task', () =>
    createReferrerWithdrawTaskController(servicesPlugin),
  );

  const getUserFeesCtrl = withTraceSync('loyalty.init.controllers.get_user_fees', () =>
    getUserFeesController(servicesPlugin),
  );

  const plugin = withTraceSync('loyalty.init.controllers.plugin', () =>
    new Elysia({ name: 'Controllers' })
      .use(getProtocolFeesCtrl)
      .use(getReferralsCtrl)
      .use(registerReferralCtrl)
      .use(getReferrerBalancesCtrl)
      .use(getReferrerRewardsCtrl)
      .use(getReferrerWithdrawalsCtrl)
      .use(createReferrerWithdrawTaskCtrl)
      .use(getUserFeesCtrl),
  );

  return plugin;
};

export type ControllersPlugin = ReturnType<typeof createControllersPlugin>;
