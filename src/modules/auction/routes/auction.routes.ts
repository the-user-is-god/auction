import { Router } from "express";
import { createAuction, getAuctionById, placeBid } from "../controllers/auction.controller.js";
import { protect } from "@common/middleware/auth.middleware.js";
import { validate } from "@common/middleware/validation.middleware.js";
import { createAuctionSchema } from "../dto/requests/create-auction.dto.js";
import { auctionIdParamSchema, placeBidBodySchema } from "../dto/requests/place-bid.dto.js";

export const auctionRoutes = Router();

auctionRoutes.post("/", protect, validate("body", createAuctionSchema), createAuction);
auctionRoutes.get("/:auctionId", getAuctionById);
auctionRoutes.post(
  "/:auctionId/bids",
  protect,
  validate("params", auctionIdParamSchema),
  validate("body", placeBidBodySchema),
  placeBid,
);
