import { PAGINATION_RULES } from "@common/rules/pagination.rules.js";
import { z } from "zod";

export const paginationQuerySchema = z.object({
  limit: z.coerce
    .number("Limit must be a number")
    .int("Limit must be a whole number")
    .min(PAGINATION_RULES.MIN_LIMIT, `Limit must be at least ${PAGINATION_RULES.MIN_LIMIT}`)
    .max(PAGINATION_RULES.MAX_LIMIT, `Limit cannot exceed ${PAGINATION_RULES.MAX_LIMIT}`)
    .default(10),

  offset: z.coerce
    .number("Offset must be a number")
    .int("Offset must be a whole number")
    .min(PAGINATION_RULES.MIN_OFFSET, `Offset cannot be less than ${PAGINATION_RULES.MIN_OFFSET}`)
    .max(PAGINATION_RULES.MAX_OFFSET, `Offset cannot exceed ${PAGINATION_RULES.MAX_OFFSET}`)
    .default(0),
});

export type PaginationQueryInput = z.infer<typeof paginationQuerySchema>;
