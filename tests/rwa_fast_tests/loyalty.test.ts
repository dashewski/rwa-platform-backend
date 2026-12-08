import { expect, test, describe, beforeAll } from "bun:test";
import { ethers, Wallet, JsonRpcProvider } from "ethers";
import { REFERRAL_TREASURY_ADDRESS, TESTNET_RPC, HOLD_TOKEN_ADDRESS } from "../utils/config";
import { makeGraphQLRequest } from "../utils/graphql/makeGraphQLRequest";
import { authenticate } from "../utils/authenticate";
import { requestHold, requestGas } from "../utils/requestTokens";
import { readFile } from "fs/promises";
import { join } from "path";
import {
  REGISTER_REFERRAL,
  CREATE_REFERRER_WITHDRAW_TASK,
  GET_PROTOCOL_FEES,
  GET_USER_FEES,
  GET_REFERRALS,
  GET_REFERRER_BALANCES,
  GET_REFERRER_WITHDRAWS,
  GET_REFERRER_CLAIM_HISTORY,
} from "../utils/graphql/schema/loyalty";
import { GET_VALIDATION_TASK } from "../utils/graphql/schema/validators-pool";

interface PoolData {
  poolId: string;
  businessId: string;
  companyId: string;
  poolAddress: string;
  rwaAddress: string;
  ownerWallet: string;
  ownerPrivateKey: string;
  accessToken: string;
  chainId: string;
  poolData: any;
}

describe("Loyalty Flow", () => {
  let chainId: string;
  let provider: JsonRpcProvider;
  let wallet: Wallet;
  let wallet2: Wallet;
  let wallet3: Wallet;
  let accessToken: string;
  let accessToken2: string;
  let accessToken3: string;
  let userId: string;
  let userId2: string;
  let userId3: string;
  let referralId: string;
  let withdrawTaskId: string;
  let poolData: PoolData;

  const poolDataPath = join(__dirname, "pool-data.json");

  beforeAll(async () => {
    // Load pool data
    const rawData = await readFile(poolDataPath, 'utf-8');
    poolData = JSON.parse(rawData);

    chainId = poolData.chainId;
    provider = new ethers.JsonRpcProvider(TESTNET_RPC);
    wallet = ethers.Wallet.createRandom().connect(provider) as any;
    wallet2 = ethers.Wallet.createRandom().connect(provider) as any;
    wallet3 = ethers.Wallet.createRandom().connect(provider) as any;
    ({ accessToken, userId } = await authenticate(wallet));
    ({ accessToken: accessToken2, userId: userId2 } = await authenticate(wallet2));
    ({ accessToken: accessToken3, userId: userId3 } = await authenticate(wallet3));

    // Request tokens for trading
    await requestHold(accessToken, 1000);
    await requestGas(accessToken, 0.002);
    await requestHold(accessToken2, 1000);
    await requestGas(accessToken2, 0.002);
    await requestHold(accessToken3, 1000);
    await requestGas(accessToken3, 0.002);

    await new Promise(resolve => setTimeout(resolve, 10000));
  });

  describe("Authentication Tests", () => {
    test("should require authentication for registering referral", async () => {
      const result = await makeGraphQLRequest(REGISTER_REFERRAL, {
        input: {
          referrerId: userId2,
        },
      });

      expect(result.errors).toBeDefined();
      expect(result.errors[0].message).toBe("Authentication required");
    });

    test("should require authentication for creating referrer withdraw task", async () => {
      const result = await makeGraphQLRequest(
        CREATE_REFERRER_WITHDRAW_TASK,
        {
          input: {
            chainId: "97",
            tokenAddress: "0x1234567890123456789012345678901234567890",
            amount: "1000000000000000000",
          },
        }
      );

      expect(result.errors).toBeDefined();
      expect(result.errors[0].message).toBe("Authentication required");
    });
  });

  describe("Referral System Tests", () => {
    test("should register a referral with a referrer", async () => {
      const result = await makeGraphQLRequest(
        REGISTER_REFERRAL,
        {
          input: {
            referrerId: userId2,
          },
        },
        accessToken,
      );

      expect(result.errors).toBeUndefined();
      expect(result.data.registerReferral).toBeDefined();
      expect(result.data.registerReferral.userWallet).toBe(wallet.address.toLowerCase());
      expect(result.data.registerReferral.userId).toBe(userId);
      expect(result.data.registerReferral.referrerWallet).toBe(wallet2.address.toLowerCase());
      expect(result.data.registerReferral.referrerId).toBe(userId2);
      expect(result.data.registerReferral.id).toBeDefined();
      referralId = result.data.registerReferral.id;
    });

    test("should register a referral without a referrer", async () => {
      const result = await makeGraphQLRequest(
        REGISTER_REFERRAL,
        {
          input: {},
        },
        accessToken3,
      );

      expect(result.errors).toBeUndefined();
      expect(result.data.registerReferral).toBeDefined();
      expect(result.data.registerReferral.userWallet).toBe(wallet3.address.toLowerCase());
      expect(result.data.registerReferral.userId).toBe(userId3);
      expect(result.data.registerReferral.referrerWallet).toBe(null);
      expect(result.data.registerReferral.referrerId).toBe(null);
    });

    test("should not allow user to refer themselves", async () => {
      const result = await makeGraphQLRequest(
        REGISTER_REFERRAL,
        {
          input: {
            referrerId: userId,
          },
        },
        accessToken,
      );

      expect(result.errors).toBeDefined();
      expect(result.errors[0].message).toBe("Failed to register referral");
    });

    test("should not allow user to register referral twice", async () => {
      const result = await makeGraphQLRequest(
        REGISTER_REFERRAL,
        {
          input: {
            referrerId: userId2,
          },
        },
        accessToken,
      );

      expect(result.errors).toBeDefined();
      expect(result.errors[0].message).toBe("Failed to register referral");
    });

    test("should get referrals with filter by userId", async () => {
      const result = await makeGraphQLRequest(
        GET_REFERRALS,
        {
          input: {
            filter: {
              userId: userId,
            },
          },
        },
        accessToken,
      );

      expect(result.errors).toBeUndefined();
      expect(result.data.getReferrals).toBeDefined();
      expect(result.data.getReferrals).toBeArray();
      expect(result.data.getReferrals.length).toBe(1);
      expect(result.data.getReferrals[0].userId).toBe(userId);
      expect(result.data.getReferrals[0].referrerId).toBe(userId2);
    });

    test("should get referrals by referrerId", async () => {
      const result = await makeGraphQLRequest(
        GET_REFERRALS,
        {
          input: {
            filter: {
              referrerId: userId2,
            },
          },
        },
        accessToken2,
      );

      expect(result.errors).toBeUndefined();
      expect(result.data.getReferrals).toBeDefined();
      expect(result.data.getReferrals).toBeArray();
      expect(result.data.getReferrals.length).toBe(1);
      expect(result.data.getReferrals[0].referrerId).toBe(userId2);
    });
  });

  describe("Fees Query Tests", () => {
    test("should get fees with empty result for new wallet", async () => {
      const result = await makeGraphQLRequest(
        GET_USER_FEES,
        {
          input: {
            userWallet: wallet.address.toLowerCase(),
            chainId: chainId,
            feesTokenAddress: HOLD_TOKEN_ADDRESS.toLowerCase(),
          },
        },
        accessToken
      );

      expect(result.errors).toBeUndefined();
      expect(result.data.getUserFees).toBeDefined();
      expect(result.data.getUserFees.totalProtocolFees).toBe("0");
    });


    test("should get fees after trading for user without referrer", async () => {
      // Perform trading to generate fees
      const poolContract = new ethers.Contract(
        poolData.poolAddress,
        [
          "function estimateMint(uint256 rwaAmount, bool allowPartial) public view returns (uint256 holdAmountWithFee, uint256 fee, uint256 actualRwaAmount)",
          "function mint(uint256 rwaAmount, uint256 maxHoldAmount, uint256 validUntil, bool allowPartial) external",
          "function holdToken() public view returns (address)",
        ],
        wallet3
      );

      const holdTokenAddress = await poolContract.holdToken();
      const holdToken = new ethers.Contract(
        holdTokenAddress,
        ["function approve(address spender, uint256 amount) public returns (bool)"],
        wallet3
      );

      await holdToken.approve(poolData.poolAddress, ethers.MaxUint256);

      await new Promise(r => setTimeout(r, 1000))

      const rwaAmount = "1000";
      const [holdAmountWithFee] = await poolContract.estimateMint(rwaAmount, true);
      const validUntil = Math.floor(Date.now() / 1000) + 3600;
      const maxHoldAmount = BigInt(holdAmountWithFee) * BigInt(110) / BigInt(100);

      const mintTx = await poolContract.mint(
        rwaAmount,
        maxHoldAmount,
        validUntil,
        true,
        {
          gasLimit: 1000000,
          gasPrice: 1000000000,
        }
      );
      await mintTx.wait(20);

      await new Promise(resolve => setTimeout(resolve, 15000));

      const result = await makeGraphQLRequest(
        GET_USER_FEES,
        {
          input: {
            userWallet: wallet3.address.toLowerCase(),
            chainId: chainId,
            feesTokenAddress: holdTokenAddress.toLowerCase(),
          },
        },
        accessToken3
      );

      expect(result.errors).toBeUndefined();
      expect(result.data.getUserFees).toBeDefined();
      expect(BigInt(result.data.getUserFees.totalProtocolFees)).toBeGreaterThan(0n);
    });

    test("should get fees for referred user and generate rewards", async () => {
      // Perform trading to generate fees
      const poolContract = new ethers.Contract(
        poolData.poolAddress,
        [
          "function estimateMint(uint256 rwaAmount, bool allowPartial) public view returns (uint256 holdAmountWithFee, uint256 fee, uint256 actualRwaAmount)",
          "function mint(uint256 rwaAmount, uint256 maxHoldAmount, uint256 validUntil, bool allowPartial) external",
          "function holdToken() public view returns (address)",
        ],
        wallet
      );

      const holdTokenAddress = await poolContract.holdToken();
      const holdToken = new ethers.Contract(
        holdTokenAddress,
        ["function approve(address spender, uint256 amount) public returns (bool)"],
        wallet
      );

      await holdToken.approve(poolData.poolAddress, ethers.MaxUint256);

      await new Promise(r => setTimeout(r, 1000))

      const rwaAmount = "1000";
      const [holdAmountWithFee] = await poolContract.estimateMint(rwaAmount, true);
      const validUntil = Math.floor(Date.now() / 1000) + 3600;
      const maxHoldAmount = BigInt(holdAmountWithFee) * BigInt(110) / BigInt(100);

      const mintTx = await poolContract.mint(
        rwaAmount,
        maxHoldAmount,
        validUntil,
        true,
        {
          gasLimit: 1000000,
          gasPrice: 1000000000,
        }
      );
      await mintTx.wait(20);

      await new Promise(resolve => setTimeout(resolve, 15000));

      const result = await makeGraphQLRequest(
        GET_PROTOCOL_FEES,
        {
          input: {
            filter: {
              userWallet: wallet.address.toLowerCase(),
              chainId: chainId,
            },
          },
        },
        accessToken
      );

      expect(result.errors).toBeUndefined();
      expect(result.data.getProtocolFees).toBeDefined();
      expect(result.data.getProtocolFees).toBeArray();
      expect(result.data.getProtocolFees.length).toBeGreaterThan(0);
    });

    test("should get referral rewards for referrer", async () => {
      const result = await makeGraphQLRequest(
        GET_REFERRER_BALANCES,
        {
          input: {
            filter: {
              referrerWallet: wallet2.address.toLowerCase(),
            },
          },
        },
        accessToken2
      );

      expect(result.errors).toBeUndefined();
      expect(result.data.getReferrerBalances).toBeDefined();
      expect(result.data.getReferrerBalances).toBeArray();
    });
  });

  describe("Referrer Withdraw Tests", () => {
    test("should create withdraw task and claim rewards", async () => {
      const feesResult = await makeGraphQLRequest(
        GET_REFERRER_BALANCES, {
          input: {
            filter: {
              referrerWallet: wallet2.address.toLowerCase(),
            }
          }
        }, accessToken2
      );

      expect(feesResult.errors).toBeUndefined();
      expect(feesResult.data.getReferrerBalances).toBeDefined();
      expect(feesResult.data.getReferrerBalances.length).toBeGreaterThan(0);

      const fee = feesResult.data.getReferrerBalances[0];
      // Withdrawable = lifetime accrual minus what was already taken.
      const amount = (BigInt(fee.totalRewardAmount) - BigInt(fee.totalWithdrawnAmount)).toString();
      const holdTokenAddress = fee.tokenAddress;

      const createWithdrawTaskResult = await makeGraphQLRequest(
        CREATE_REFERRER_WITHDRAW_TASK,
        {
          input: {
            chainId: chainId,
            tokenAddress: holdTokenAddress,
            amount: amount,
          },
        },
        accessToken2
      );

      expect(createWithdrawTaskResult.errors).toBeUndefined();
      const withdrawTaskData = createWithdrawTaskResult.data.createReferrerWithdrawTask;
      expect(withdrawTaskData).toBeDefined();
      expect(withdrawTaskData.approvalSignaturesTaskId).toBeDefined();

      const taskId = withdrawTaskData.approvalSignaturesTaskId;

      // Wait for signatures to be processed
      await new Promise(resolve => setTimeout(resolve, 10000));

      const taskResult = await makeGraphQLRequest(
        GET_VALIDATION_TASK,
        {
          input: {
            taskId: taskId
          }
        },
        accessToken2
      );

      expect(taskResult.errors).toBeUndefined();
      const signatureTask = taskResult.data.getValidationTask;
      expect(signatureTask).toBeDefined();
      expect(signatureTask.completed).toBe(true);
      expect(signatureTask.signatures).toBeArray();
      expect(signatureTask.signatures.length).toBeGreaterThan(0);

      const signaturesData = signatureTask.signatures;
      const signers = signaturesData.map((sig: any) => ethers.getAddress(sig.validator));
      const signatures = signaturesData.map((sig: any) => sig.signature);
      const deadline = signatureTask.expired;

      const referralTreasuryContract = new ethers.Contract(
        REFERRAL_TREASURY_ADDRESS,
        [
          "function withdraw(address token, uint256 amount, uint256 deadline, address[] calldata signers, bytes[] calldata signatures) external",
        ],
        wallet2
      );

      const holdToken = new ethers.Contract(
        holdTokenAddress,
        ["function balanceOf(address account) view returns (uint256)"],
        provider
      );

      const balanceBefore = await holdToken.balanceOf(wallet2.address);

      const withdrawTx = await referralTreasuryContract.withdraw(
        holdTokenAddress,
        BigInt(amount),
        BigInt(deadline),
        signers,
        signatures,
        {
          gasLimit: 1200000,
          gasPrice: 1000000000,
        }
      );
      await withdrawTx.wait();

      const balanceAfter = await holdToken.balanceOf(wallet2.address);

      expect(balanceAfter).toBeGreaterThan(balanceBefore);
      expect(balanceAfter).toBe(balanceBefore + BigInt(amount));
    });

    test("should get referrer withdraws", async () => {
      const result = await makeGraphQLRequest(
        GET_REFERRER_WITHDRAWS,
        {
          input: {
            filter: {
              referrerId: userId2,
            },
          },
        },
        accessToken2,
      );

      expect(result.errors).toBeUndefined();
      expect(result.data.getReferrerWithdrawals).toBeDefined();
      expect(result.data.getReferrerWithdrawals).toBeArray();
      expect(result.data.getReferrerWithdrawals.length).toBeGreaterThan(0);
    });

  });

  describe("Referrer Claim History Tests", () => {
    test("should get referrer claim history", async () => {
      const result = await makeGraphQLRequest(
        GET_REFERRER_CLAIM_HISTORY,
        {
          input: {
            filter: {
              referrerId: userId2,
            },
          },
        },
        accessToken2,
      );

      expect(result.errors).toBeUndefined();
      expect(result.data.getReferrerRewards).toBeDefined();
      expect(result.data.getReferrerRewards).toBeArray();
      expect(result.data.getReferrerRewards.length).toBeGreaterThan(0);
    });

    test("should get referrer claim history by referral wallet", async () => {
      const result = await makeGraphQLRequest(
        GET_REFERRER_CLAIM_HISTORY,
        {
          input: {
            filter: {
              referralWallet: wallet.address.toLowerCase(),
            },
          },
        },
        accessToken,
      );

      expect(result.errors).toBeUndefined();
      expect(result.data.getReferrerRewards).toBeDefined();
      expect(result.data.getReferrerRewards).toBeArray();
    });
  });

  describe("Input Validation Tests", () => {
    test("should validate referrerId format if provided", async () => {
      const result = await makeGraphQLRequest(
        REGISTER_REFERRAL,
        {
          input: {
            referrerId: "invalid-uuid",
          },
        },
        accessToken3,
      );

      expect(result.errors).toBeDefined();
    });

    test("should validate chain ID format", async () => {
      const result = await makeGraphQLRequest(
        CREATE_REFERRER_WITHDRAW_TASK,
        {
          input: {
            chainId: "invalid-chain",
            tokenAddress: "0x1234567890123456789012345678901234567890",
            amount: "1000000000000000000",
          },
        },
        accessToken2
      );

      expect(result.errors).toBeDefined();
    });

    test("should validate token address format", async () => {
      const result = await makeGraphQLRequest(
        CREATE_REFERRER_WITHDRAW_TASK,
        {
          input: {
            chainId: "97",
            tokenAddress: "invalid-token-address",
            amount: "1000000000000000000",
          },
        },
        accessToken2
      );

      expect(result.errors).toBeDefined();
    });

    test("should validate amount format", async () => {
      const result = await makeGraphQLRequest(
        CREATE_REFERRER_WITHDRAW_TASK,
        {
          input: {
            chainId: "97",
            tokenAddress: "0x1234567890123456789012345678901234567890",
            amount: "invalid-amount",
          },
        },
        accessToken2
      );

      expect(result.errors).toBeDefined();
    });
  });

});