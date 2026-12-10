import { Errors } from "@common/utils/errors.js";

export const PAGINATION_RULES = {
  MIN_LIMIT: 1,
  MAX_LIMIT: 20,
  MIN_OFFSET: 0,
  MAX_OFFSET: 1000, // Optional: prevents deep-offset DB slowdowns
} as const;

export function validatePagination(limit: number, offset: number): void {
  if (!Number.isInteger(limit) || !Number.isInteger(offset)) {
    throw Errors.badRequest("Limit and offset must be whole numbers");
  }

  if (limit < PAGINATION_RULES.MIN_LIMIT || limit > PAGINATION_RULES.MAX_LIMIT) {
    throw Errors.badRequest(
      `Limit must be between ${PAGINATION_RULES.MIN_LIMIT} and ${PAGINATION_RULES.MAX_LIMIT}`,
    );
  }

  if (offset < PAGINATION_RULES.MIN_OFFSET) {
    throw Errors.badRequest(`Offset cannot be less than ${PAGINATION_RULES.MIN_OFFSET}`);
  }

  if (offset > PAGINATION_RULES.MAX_OFFSET) {
    throw Errors.badRequest(`Offset cannot exceed ${PAGINATION_RULES.MAX_OFFSET}`);
  }
}
