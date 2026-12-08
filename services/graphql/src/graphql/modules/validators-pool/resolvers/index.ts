import type { Resolvers } from '../../../generated/types';
import { getValidationTask } from './queries/getValidationTask';

export const validatorsPoolResolvers: Resolvers = {
  Query: {
    getValidationTask,
  },
};
