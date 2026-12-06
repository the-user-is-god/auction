import { AUCTION_CATEGORIES } from "@modules/auction/domain/auction.types.js";
import { z } from "zod";

export const updateAuctionSchema = z
  .object({
    title: z.string().trim().min(3, "Title must be at least 3 characters").max(150).optional(),
    description: z.string().trim().max(5000).nullable().optional(),
    category: z.enum(AUCTION_CATEGORIES).optional(),
    images: z.array(z.url("Each image must be a valid URL")).min(1).optional(),
    isFeatured: z.boolean().optional(),
    // Restrict status input at the schema level to only user-allowed states
    status: z.enum(["DRAFT", "SCHEDULED"]).optional(),
    startingPrice: z.number().nonnegative("Starting price cannot be negative").optional(),
    bidStep: z.number().positive("Bid step must be positive").optional(),
    reservePrice: z.number().nonnegative("Reserve price cannot be negative").nullable().optional(),
    startTime: z.coerce.date().optional(),
    endTime: z.coerce.date().optional(),
    extensionWindowSecs: z.number().int().nonnegative().optional(),
    extensionSecs: z.number().int().nonnegative().optional(),
  })
  .strict(); // Rejects unknown fields like ownerId, currentBid, or bidCount
