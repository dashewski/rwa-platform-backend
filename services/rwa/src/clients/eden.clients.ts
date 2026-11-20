import type { App as SignersManagerApp } from '@services/signers-manager/src';
import type { App as ValidatorsPoolApp } from '@services/validators-pool/src';
import { createEdenTreatyClient } from '@shared/monitoring/src/eden';

export const createSignersManagerClient = (url: string) => {
  return createEdenTreatyClient<SignersManagerApp>(url);
};

export type SignersManagerClient = ReturnType<typeof createSignersManagerClient>;

export const createValidatorsPoolClient = (url: string) => {
  return createEdenTreatyClient<ValidatorsPoolApp>(url);
};

export type ValidatorsPoolClient = ReturnType<typeof createValidatorsPoolClient>;
