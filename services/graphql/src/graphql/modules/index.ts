import { mergeResolvers } from '@graphql-tools/merge';
import { aiAssistantResolvers } from './ai-assistant/resolvers';
import { testnetFaucetResolvers } from './testnet-faucet/resolvers';
import { validatorsPoolResolvers } from './validators-pool/resolvers';
import { rwaResolvers } from './rwa/resolvers';
import { documentsResolvers } from './documents/resolvers';
import { galleryResolvers } from './gallery/resolvers';
import { faqResolvers } from './faq/resolvers';
import { blogResolvers } from './blog/resolvers';
import { questionsResolvers } from './questions/resolvers';
import { portfolioResolvers } from './portfolio/resolvers';
import { companyResolvers } from './company/resolvers';
import { chartsResolvers } from './charts/resolvers';
import { reactionsResolvers } from './reactions/resolvers';
import { loyaltyResolvers } from './loyalty/resolvers';
import { daoResolvers } from './dao/resolvers';
import { aiEvaluatorResolvers } from './ai-evaluator/resolvers';

export const resolvers = mergeResolvers([
  aiAssistantResolvers,
  testnetFaucetResolvers,
  validatorsPoolResolvers,
  rwaResolvers,
  documentsResolvers,
  galleryResolvers,
  faqResolvers,
  blogResolvers,
  questionsResolvers,
  companyResolvers,
  portfolioResolvers,
  chartsResolvers,
  reactionsResolvers,
  loyaltyResolvers,
  daoResolvers,
  aiEvaluatorResolvers,
]);
