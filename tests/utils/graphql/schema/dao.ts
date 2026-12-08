import { gql } from "graphql-request";

// The dao service exposes no `Staking` aggregate: the per-user stake lives on
// DaoUser (platformTokenStakedAmount + stakingLockTimestamp), and the per-event
// ledger lives in StakingHistory. GET_STAKING therefore reads DaoUser.
export const GET_STAKING = gql`
  query GetStaking($input: GetDaoUsersFilterInput) {
    getDaoUsers(input: $input) {
      id
      user
      platformTokenStakedAmount
      stakingLockTimestamp
      chainId
      createdAt
      updatedAt
    }
  }
`;

export const GET_PROPOSALS = gql`
  query GetProposals($input: GetProposalsFilterInput) {
    getProposals(input: $input) {
      id
      proposalId
      proposer
      target
      data
      description
      creationTime
      endTime
      executed
      cancelled
      chainId
      transactionHash
      logIndex
      blockNumber
      createdAt
      updatedAt
    }
  }
`;

export const GET_VOTES = gql`
  query GetProposalVotes($input: GetProposalVotesFilterInput) {
    getProposalVotes(input: $input) {
      id
      proposalId
      voter
      support
      weight
      reason
      chainId
      transactionHash
      logIndex
      blockNumber
      createdAt
      updatedAt
    }
  }
`;

export const GET_STAKING_HISTORY = gql`
  query GetStakingHistory($input: GetStakingHistoryFilterInput) {
    getStakingHistory(input: $input) {
      id
      staker
      type
      amount
      newVotingPower
      chainId
      transactionHash
      logIndex
      blockNumber
      createdAt
      updatedAt
    }
  }
`;

export const GET_TIMELOCK_TASKS = gql`
  query GetTimelockTasks($input: GetTimelockTasksFilterInput) {
    getTimelockTasks(input: $input) {
      id
      target
      data
      eta
      executed
      cancelled
      chainId
      creationTx
      creationBlockNumber
      creationLogIndex
      executeTx
      executeBlockNumber
      executeLogIndex
      cancelledTx
      cancelledBlockNumber
      cancelledLogIndex
      createdAt
      updatedAt
    }
  }
`;

export const GET_TREASURY_WITHDRAWS = gql`
  query GetTreasuryWithdrawals($input: GetTreasuryWithdrawalsFilterInput) {
    getTreasuryWithdrawals(input: $input) {
      id
      to
      token
      isNative
      amount
      chainId
      transactionHash
      logIndex
      blockNumber
      createdAt
      updatedAt
    }
  }
`;