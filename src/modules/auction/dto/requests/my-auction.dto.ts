import z from "zod";
import { paginationQuerySchema } from "./paginaton.dto.js";
import { AUCTION_STATUS } from "@modules/auction/domain/auction.types.js";

export const ALL_AUCTION_STATUSES: AUCTION_STATUS[] = [
  "DRAFT",
  "SCHEDULED",
  "ACTIVE",
  "ENDED",
  "SUSPENDED",
  "UNSOLD",
  "PENDING_PAYMENT",
  "COMPLETED",
  "CANCELLED",
  "DISPUTED",
  "REFUNDED",
];

export const myAuctionsQuerySchema = paginationQuerySchema.extend({
  status: z.enum(ALL_AUCTION_STATUSES).optional(),
});
