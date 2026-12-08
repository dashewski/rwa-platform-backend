process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

import { LOCAL_DEPLOYMENT_ADDRESSES } from './localAddresses';

const BASE_DOMAIN = 'rwa.local';

export const GATEWAY_URL = `https://${BASE_DOMAIN}/api/graphql`;
export const GATEWAY_REST_URL = `https://${BASE_DOMAIN}`;
export const AUTH_URL = `https://${BASE_DOMAIN}/api/auth`;

export const TESTNET_RPC =
  process.env.TESTNET_RPC ?? "http://127.0.0.1:8545";

export const FACTORY_ADDRESS = LOCAL_DEPLOYMENT_ADDRESSES.Factory;
export const HOLD_TOKEN_ADDRESS = LOCAL_DEPLOYMENT_ADDRESSES.HoldToken;
export const DAO_STAKING_ADDRESS = LOCAL_DEPLOYMENT_ADDRESSES.DaoStaking;
export const GOVERNANCE_ADDRESS = LOCAL_DEPLOYMENT_ADDRESSES.Governance;
export const PLATFORM_TOKEN_ADDRESS = LOCAL_DEPLOYMENT_ADDRESSES.PlatformToken;
export const TIMELOCK_ADDRESS = LOCAL_DEPLOYMENT_ADDRESSES.Timelock;
export const TREASURY_ADDRESS = LOCAL_DEPLOYMENT_ADDRESSES.Treasury;
export const REFERRAL_TREASURY_ADDRESS = LOCAL_DEPLOYMENT_ADDRESSES.ReferralTreasury;
export const CONFIG_ADDRESS = LOCAL_DEPLOYMENT_ADDRESSES.Config;

// Testnet-faucet wallet on the stand (serves gas/token requests).
// Wallet addresses are not part of deployments/ — they follow the keys in
// RWA/.env (FAUCET_WALLET) and infrastructure/docker/.env (validator keys).
export const FAUCET_ADDRESS = "0x6b2EA29d88cf631fe912b82EAB481f2759f10884";
// Stand deployer account: the key in RWA/.env (DEPLOYER); owns the HoldToken supply
export const DEPLOYER_ADDRESS = "0x1583346023Cc59dAF26E0dDaF8221e41A6b3EB83";
