/**
 * Addresses of the locally deployed protocol.
 *
 * GENERATED FILE — do not edit by hand.
 * Regenerate with:  node scripts/generate-backend-addresses.mjs local
 * in the RWA contracts repository (source: deployments/local).
 *
 * Signers on that deployment are the ones listed in the RWA repo .env
 * (DEPLOYER, SIGNER_1..3); their private keys live in
 * infrastructure/docker/.env of this repo as VALIDATOR_1..3_PRIVATE_KEY.
 *
 * Addresses change on every fresh deployment — never commit a stale copy
 * expecting it to match a running node.
 */
export const LOCAL_DEPLOYMENT_ADDRESSES = {
  "AddressBook": "0xE8EDC237697574367b52e24a3840D1DD5618eae7",
  "Config": "0x03236E63b102664f6B571DCf3bD423739E28cb2a",
  "DaoStaking": "0x82Fe505FdC9299D6f3c4E2A05e224E92FbbbA9F2",
  "EventEmitter": "0x28ad4F315c1601f52666728aeE291812c8e5A100",
  "Factory": "0x7AAb621de09FbD3EC0ddbAcF42945044F70250C2",
  "Governance": "0x2df9A8b38B0fc6E4648EE3dfEfe12d3DaF085f31",
  "HoldToken": "0x8ee64FF21e9198FD304D07DA5E908E0755Ee5227",
  "PlatformToken": "0xc6F3B079A19585151a66c0c3DbEE5D663066B2f4",
  "PoolImplementation": "0x26C398EB685818Fb231A987f5FC47C5f56D8070b",
  "RWAImplementation": "0xD4Cf98614F7eB72850DaD4Ea23d8a8B8596192D4",
  "ReferralTreasury": "0xa4Ab6796b374c1013D7CcE49FF68E5296FC9e6E7",
  "Timelock": "0x1e86CA27C2D06f29086F8Ff1b6107B971b13Db70",
  "Treasury": "0x03B000AE6AeAa400656a0e1b057c3EB1AEcA79b3"
} as const;

/** Names of every contract present in the local deployment. */
export type LocalContractName = keyof typeof LOCAL_DEPLOYMENT_ADDRESSES;
