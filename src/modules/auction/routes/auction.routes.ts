import { Router } from "express";
import {
  createAuction,
  findPaginatedAuctions,
  getAuctionById,
  placeBid,
  updateAuction,
} from "../controllers/auction.controller.js";
import { protect } from "@common/middleware/auth.middleware.js";
import { validate } from "@common/middleware/validation.middleware.js";
import { createAuctionSchema } from "../dto/requests/create-auction.dto.js";
import { auctionIdParamSchema, placeBidBodySchema } from "../dto/requests/place-bid.dto.js";
import { updateAuctionSchema } from "../dto/requests/update-auction.dto.js";
import { paginationQuerySchema } from "../dto/requests/paginaton.dto.js";

export const auctionRoutes = Router();

auctionRoutes.post("/", protect, validate("body", createAuctionSchema), createAuction);
auctionRoutes.get("/:auctionId", getAuctionById);
auctionRoutes.get("/", validate("query", paginationQuerySchema), findPaginatedAuctions);
auctionRoutes.post(
  "/:auctionId/bids",
  protect,
  validate("params", auctionIdParamSchema),
  validate("body", placeBidBodySchema),
  placeBid,
);
auctionRoutes.patch(
  "/:auctionId",
  protect,
  validate("params", auctionIdParamSchema),
  validate("body", updateAuctionSchema),
  updateAuction,
);
