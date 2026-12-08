export const REGISTER_REFERRAL = `
  mutation RegisterReferral($input: RegisterReferralInput!) {
    registerReferral(input: $input) {
      id
      userWallet
      userId
      referrerWallet
      referrerId
      createdAt
      updatedAt
    }
  }
`;

export const CREATE_REFERRER_WITHDRAW_TASK = `
  mutation CreateReferrerWithdrawTask($input: CreateReferrerWithdrawTaskInput!) {
    createReferrerWithdrawTask(input: $input) {
      id
      referrerId
      referrerWallet
      chainId
      tokenAddress
      totalRewardAmount
      totalWithdrawnAmount
      approvalSignaturesTaskId
      approvalSignaturesTaskExpired
      approvalSignaturesTaskAvailableAt
      createdAt
      updatedAt
    }
  }
`;

// `getFees` was an aggregate that no longer exists. The fee ledger is now
// getProtocolFees (one row per Factory/Pool event), and the per-user rate
// tier is getUserFees (an object, keyed by wallet + chain + fee token).
export const GET_PROTOCOL_FEES = `
  query GetProtocolFees($input: GetProtocolFeesFilterInput) {
    getProtocolFees(input: $input) {
      id
      eventType
      chainId
      userWallet
      feeToken
      poolAddress
      rwaAddress
      amount
      transactionHash
      logIndex
      blockNumber
      createdAt
      updatedAt
    }
  }
`;

export const GET_USER_FEES = `
  query GetUserFees($input: GetUserFeesFilterInput!) {
    getUserFees(input: $input) {
      userWallet
      chainId
      feesTokenAddress
      totalProtocolFees
      createRWAFee
      createPoolFeeRatio
    }
  }
`;

// What the referrer can withdraw lives on ReferrerBalance, not on the fee ledger:
// totalRewardAmount is the lifetime accrual, totalWithdrawnAmount what was taken.
export const GET_REFERRER_BALANCES = `
  query GetReferrerBalances($input: GetReferrerBalancesFilterInput) {
    getReferrerBalances(input: $input) {
      id
      referrerWallet
      referrerId
      chainId
      tokenAddress
      totalRewardAmount
      totalWithdrawnAmount
      approvalSignaturesTaskId
      approvalSignaturesTaskExpired
      approvalSignaturesTaskAvailableAt
      createdAt
      updatedAt
    }
  }
`;

export const GET_REFERRALS = `
  query GetReferrals($input: GetReferralsFilterInput) {
    getReferrals(input: $input) {
      id
      userWallet
      userId
      referrerWallet
      referrerId
      createdAt
      updatedAt
    }
  }
`;

export const GET_REFERRER_WITHDRAWS = `
  query GetReferrerWithdrawals($input: GetReferrerWithdrawalsFilterInput) {
    getReferrerWithdrawals(input: $input) {
      id
      referrerWallet
      referrerId
      chainId
      tokenAddress
      amount
      transactionHash
      logIndex
      blockNumber
      createdAt
      updatedAt
    }
  }
`;

// The claim history is the ReferrerReward ledger: the same collection records
// what a referral earned, and a withdrawal is the matching outflow on the
// balance. `getReferrerClaimHistory` never existed in this schema.
export const GET_REFERRER_CLAIM_HISTORY = `
  query GetReferrerRewards($input: GetReferrerRewardsFilterInput) {
    getReferrerRewards(input: $input) {
      id
      referrerWallet
      referrerId
      referralWallet
      chainId
      tokenAddress
      amount
      transactionHash
      logIndex
      blockNumber
      createdAt
      updatedAt
    }
  }
`;