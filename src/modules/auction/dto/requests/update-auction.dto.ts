import {
  AUCTION_CATEGORIES,
  CREATE_AUCTION_STATUSES,
} from "@modules/auction/domain/auction.types.js";
import { z } from "zod";

export const updateAuctionSchema = z
  .object({
    title: z.string().trim().min(3, "Title must be at least 3 characters").max(100).optional(),
    description: z
      .string()
      .trim()
      .min(10, "Description must be at least 10 characters")
      .max(2000)
      .optional(),
    category: z.enum(AUCTION_CATEGORIES).optional(),
    images: z.array(z.url("Each image must be a valid URL")).min(1).optional(),
    status: z.enum(CREATE_AUCTION_STATUSES).optional(),
    startingPrice: z.number().positive("Starting price must be greater than 0").optional(),
    bidStep: z.number().positive("Bid step must be positive").optional(),
    reservePrice: z.number().positive("Reserve price must be greater than 0").nullable().optional(),
    startTime: z.coerce.date().optional(),
    endTime: z.coerce.date().optional(),
    extensionWindowSecs: z.number().int().nonnegative().optional(),
    extensionSecs: z.number().int().nonnegative().optional(),
  })
  .strict();
