import type { App as RwaApp } from '@services/rwa/src';
import type { App as LoyaltyApp } from '@services/loyalty/src';
import { createEdenTreatyClient } from '@shared/monitoring/src/eden';

export const createEdenClient = (url: string) => {
  return createEdenTreatyClient<RwaApp>(url);
};

export type EdenClient = ReturnType<typeof createEdenClient>;

export const createLoyaltyClient = (url: string) => {
  return createEdenTreatyClient<LoyaltyApp>(url);
};

export type LoyaltyClient = ReturnType<typeof createLoyaltyClient>;
