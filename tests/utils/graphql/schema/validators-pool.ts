export const GET_VALIDATION_TASK = `
  query GetValidationTask($input: GetValidationTaskInput!) {
    getValidationTask(input: $input) {
      id
      method
      target
      ownerId
      ownerType
      requiredSignatures
      expired
      completed
      signatures {
        validator
        hash
        signature
      }
    }
  }
`;
