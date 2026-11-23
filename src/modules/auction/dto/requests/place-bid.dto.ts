import { z } from "zod";

export const placeBidBodySchema = z.object({
  amount: z.number().positive("Bid amount must be greater than zero"),
});

export const auctionIdParamSchema = z.object({
  auctionId: z.string().min(1, "Auction ID is required"),
});

export type PlaceBidDto = z.infer<typeof placeBidBodySchema>;
