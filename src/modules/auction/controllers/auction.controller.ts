import { asyncHandler } from "@common/utils/asyncHandler.js";
import { Request, Response } from "express";
import { auctionService } from "../factories/auction.factory.js";
import { AuctionMapper } from "../mappers/auction.mapper.js";
import { ApiResponse } from "@common/utils/apiResponse.js";
import { HTTP_STATUS } from "@common/constants/httpStatusCode.js";
import { Errors } from "@common/utils/errors.js";
import { AUCTION_CATEGORY, AUCTION_STATUS } from "../domain/auction.types.js";
import { CreateAuctionDto } from "../dto/requests/create-auction.dto.js";

export const createAuction = asyncHandler(async (req: Request, res: Response) => {
  const ownerId = req.user?.id;
  const auction = await auctionService.createAuction(req.body as CreateAuctionDto, ownerId);

  const responseData = AuctionMapper.toResponse(auction, req.user?.id);

  return ApiResponse.success(
    res,
    { auction: responseData },
    "Auction created successfully",
    HTTP_STATUS.CREATED,
  );
});

export const getAuctionById = asyncHandler(async (req: Request, res: Response) => {
  const { auctionId } = req.params;
  if (typeof auctionId !== "string") {
    throw Errors.badRequest("Invalid or missing auction ID");
  }
  const auction = await auctionService.getAuctionById(auctionId, req.user?.id);

  const responseData = AuctionMapper.toResponse(auction, req.user?.id);

  return ApiResponse.success(
    res,
    { auction: responseData },
    "Auction retrieved successfully",
    HTTP_STATUS.OK,
  );
});

export const placeBid = asyncHandler(async (req: Request, res: Response) => {
  const { auctionId } = req.params;
  if (typeof auctionId !== "string") {
    throw Errors.badRequest("Invalid or missing auction ID");
  }

  const bidderId = req.user?.id;

  const { amount } = req.body;
  const bidInput = {
    bidderId,
    amount,
    auctionId,
  };

  const updatedAuction = await auctionService.placeBid(bidInput);

  const responseData = AuctionMapper.toResponse(updatedAuction, req.user?.id);

  return ApiResponse.success(
    res,
    { auction: responseData },
    "Bid placed successfully",
    HTTP_STATUS.OK,
  );
});

export const updateAuction = asyncHandler(async (req: Request, res: Response) => {
  const { auctionId } = req.params;
  if (typeof auctionId !== "string") {
    throw Errors.badRequest("Invalid or missing auction ID");
  }

  const updatedAuction = await auctionService.updateAuction(auctionId, req.body, req.user?.id);

  const responseData = AuctionMapper.toResponse(updatedAuction, req.user?.id);

  return ApiResponse.success(
    res,
    { auction: responseData },
    "Auction updated successfully",
    HTTP_STATUS.OK,
  );
});

export const findPaginatedAuctions = asyncHandler(async (req: Request, res: Response) => {
  const limit = parseInt(req.query.limit as string) || 10;
  const offset = parseInt(req.query.offset as string) || 0;
  const category = req.query.category as AUCTION_CATEGORY | undefined;
  const rawStatus = req.query.status;
  const statuses = Array.isArray(rawStatus)
    ? (rawStatus as AUCTION_STATUS[])
    : rawStatus
      ? [rawStatus as AUCTION_STATUS]
      : [];

  const search = req.query.search as string | undefined;

  const { items, total } = await auctionService.findPaginated(
    limit,
    offset,
    category,
    statuses,
    search,
  );

  // const responseData = items.map(AuctionMapper.toResponse);
  const responseData = AuctionMapper.toResponseList(items, req.user?.id);

  return ApiResponse.success(
    res,
    { auctions: responseData, total },
    "Auctions retrieved successfully",
    HTTP_STATUS.OK,
  );
});

export const getMyAuctions = asyncHandler(async (req: Request, res: Response) => {
  const limit = parseInt(req.query.limit as string) || 10;
  const offset = parseInt(req.query.offset as string) || 0;
  const category = req.query.category as AUCTION_CATEGORY | undefined;
  const rawStatus = req.query.status;
  const statuses = Array.isArray(rawStatus)
    ? (rawStatus as AUCTION_STATUS[])
    : rawStatus
      ? [rawStatus as AUCTION_STATUS]
      : [];

  const search = req.query.search as string | undefined;

  const { items, total } = await auctionService.getMyAuctions(
    req.user?.id,
    limit,
    offset,
    statuses,
    category,
    search,
  );

  const responseData = AuctionMapper.toResponseList(items, req.user?.id);

  return ApiResponse.success(
    res,
    { auctions: responseData, total },
    "Auctions retrieved successfully",
    HTTP_STATUS.OK,
  );
});

export const deleteAuction = asyncHandler(async (req: Request, res: Response) => {
  const { auctionId } = req.params;
  if (typeof auctionId !== "string") {
    throw Errors.badRequest("Invalid or missing auction ID");
  }

  await auctionService.deleteAuction(auctionId, req.user?.id);

  return ApiResponse.success(res, {}, "Auction deleted successfully", HTTP_STATUS.NO_CONTENT);
});

export const cancelAuction = asyncHandler(async (req: Request, res: Response) => {
  const { auctionId } = req.params;
  if (typeof auctionId !== "string") {
    throw Errors.badRequest("Invalid or missing auction ID");
  }

  const canceledAuction = await auctionService.cancelAuction(auctionId, req.user?.id);

  const responseData = AuctionMapper.toResponse(canceledAuction, req.user?.id);

  return ApiResponse.success(
    res,
    { auction: responseData },
    "Auction canceled successfully",
    HTTP_STATUS.OK,
  );
});
