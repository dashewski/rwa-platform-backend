export const GET_BALANCES = `
  query GetBalances($input: GetBalancesInput!) {
    getBalances(input: $input) {
      id
      owner
      tokenAddress
      tokenId
      poolAddress
      chainId
      balance
      lastUpdateBlock
      createdAt
      updatedAt
    }
  }
`;

export const GET_TRANSACTIONS = `
  query GetTransactions($input: GetTransactionsInput!) {
    getTransactions(input: $input) {
      id
      from
      to
      tokenAddress
      tokenId
      poolAddress
      chainId
      transactionHash
      logIndex
      blockNumber
      amount
      createdAt
      updatedAt
    }
  }
`;