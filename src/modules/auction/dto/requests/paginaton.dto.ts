import { PAGINATION_RULES } from "@common/rules/pagination.rules.js";
import { AUCTION_CATEGORIES, AUCTION_STATUS } from "@modules/auction/domain/auction.types.js";
import { z } from "zod";

export const PUBLIC_AUCTION_STATUSES: AUCTION_STATUS[] = ["SCHEDULED", "ACTIVE"];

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

  category: z.enum(AUCTION_CATEGORIES).optional(),
  status: z.enum(PUBLIC_AUCTION_STATUSES).optional(), // Rejects DRAFT, SUSPENDED, etc. with 400
  search: z.string().trim().min(1).max(100).optional(),
});

export type PaginationQueryInput = z.infer<typeof paginationQuerySchema>;
