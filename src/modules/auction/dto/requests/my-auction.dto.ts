import z from "zod";
import { paginationQuerySchema } from "./paginaton.dto.js";
import { ALL_AUCTION_STATUSES } from "@modules/auction/domain/auction.types.js";

export const myAuctionsQuerySchema = paginationQuerySchema.extend({
  status: z.enum(ALL_AUCTION_STATUSES).optional(),
});
