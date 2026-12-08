import { Router } from "express";
import {
  cancelAuction,
  createAuction,
  deleteAuction,
  findPaginatedAuctions,
  getAuctionById,
  getMyAuctions,
  placeBid,
  updateAuction,
} from "../controllers/auction.controller.js";
import { optionalProtect, protect } from "@common/middleware/auth.middleware.js";
import { validate } from "@common/middleware/validation.middleware.js";
import { createAuctionSchema } from "../dto/requests/create-auction.dto.js";
import { auctionIdParamSchema, placeBidBodySchema } from "../dto/requests/place-bid.dto.js";
import { updateAuctionSchema } from "../dto/requests/update-auction.dto.js";
import { paginationQuerySchema } from "../dto/requests/paginaton.dto.js";
import { myAuctionsQuerySchema } from "../dto/requests/my-auction.dto.js";

export const auctionRoutes = Router();

auctionRoutes.post("/", protect, validate("body", createAuctionSchema), createAuction);
auctionRoutes.get("/my-auctions", protect, validate("query", myAuctionsQuerySchema), getMyAuctions);

auctionRoutes.get(
  "/:auctionId",
  optionalProtect,
  validate("params", auctionIdParamSchema),
  getAuctionById,
);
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
auctionRoutes.delete(
  "/:auctionId",
  protect,
  validate("params", auctionIdParamSchema),
  deleteAuction,
);

auctionRoutes.patch(
  "/:auctionId/cancel",
  protect,
  validate("params", auctionIdParamSchema),
  cancelAuction,
);
