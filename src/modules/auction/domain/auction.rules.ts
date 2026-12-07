import { Errors } from "@common/utils/errors.js";
import { AuctionEntity } from "./auction.entity.js";
import { AUCTION_STATUS, UpdateAuctionInput } from "./auction.types.js";

export function getMinimumBid(auction: AuctionEntity): number {
  return auction.currentBid === null ? auction.startingPrice : auction.currentBid + auction.bidStep;
}

export function validateBid(
  auction: AuctionEntity,
  bidderId: string,
  amount: number,
  now: Date,
): void {
  if (auction.status !== "ACTIVE") {
    throw Errors.badRequest("Auction is not active");
  }

  if (now < auction.startTime || now >= auction.endTime) {
    throw Errors.badRequest("Auction is not open");
  }

  if (bidderId === auction.ownerId) {
    throw Errors.badRequest("Owner cannot bid on their auction");
  }

  const minimumBid = getMinimumBid(auction);

  if (amount < minimumBid) {
    throw Errors.badRequest(`Minimum bid is ${minimumBid}`);
  }
}

export function validateAuctionUpdate(
  auction: AuctionEntity,
  data: UpdateAuctionInput,
  requesterId: string,
): void {
  if (requesterId !== auction.ownerId) {
    throw Errors.forbidden("Only the owner can update the auction");
  }
  // 1. Block all edits unless the auction is currently DRAFT or SCHEDULED
  const editableStatuses: AUCTION_STATUS[] = ["DRAFT", "SCHEDULED"];
  if (!editableStatuses.includes(auction.status)) {
    throw Errors.badRequest(`Cannot edit an auction while its status is ${auction.status}`);
  }

  // 2. Validate user-initiated status transitions (only DRAFT <-> SCHEDULED)
  if (data.status !== undefined && data.status !== auction.status) {
    const isValidTransition =
      (auction.status === "DRAFT" && data.status === "SCHEDULED") ||
      (auction.status === "SCHEDULED" && data.status === "DRAFT");

    if (!isValidTransition) {
      throw Errors.badRequest(`Invalid status transition from ${auction.status} to ${data.status}`);
    }
  }

  // 3. Validate numeric constraints
  if (data.startingPrice !== undefined && data.startingPrice < 0) {
    throw Errors.badRequest("Starting price cannot be negative");
  }

  if (data.bidStep !== undefined && data.bidStep <= 0) {
    throw Errors.badRequest("Bid step must be positive");
  }

  const effectiveStartingPrice = data.startingPrice ?? auction.startingPrice;
  const effectiveReservePrice =
    data.reservePrice !== undefined ? data.reservePrice : auction.reservePrice;

  if (effectiveReservePrice !== null && effectiveReservePrice < effectiveStartingPrice) {
    throw Errors.badRequest("Reserve price cannot be lower than the starting price");
  }

  // 4. Validate dates using fallback values from the existing auction
  const now = new Date();
  const effectiveStartTime = data.startTime ?? auction.startTime;
  const effectiveEndTime = data.endTime ?? auction.endTime;

  if (data.startTime !== undefined && data.startTime < now) {
    throw Errors.badRequest("Start time cannot be in the past");
  }

  if (effectiveEndTime <= effectiveStartTime) {
    throw Errors.badRequest("End time must be after start time");
  }

  // 5. Ensure scheduling requires a future start time (even if startTime wasn't in the update payload)
  if (data.status === "SCHEDULED" && effectiveStartTime <= now) {
    throw Errors.badRequest("Cannot schedule an auction with a start time in the past");
  }
}

export function validateAuctionDeletion(auction: AuctionEntity, requesterId: string): void {
  if (requesterId !== auction.ownerId) {
    throw Errors.forbidden("Only the owner can delete the auction");
  }
  const deletableStatuses: AUCTION_STATUS[] = ["DRAFT", "SCHEDULED"];
  if (!deletableStatuses.includes(auction.status) || auction.bidCount > 0) {
    throw Errors.badRequest(`Cannot delete an auction while its status is ${auction.status}`);
  }
}

export function validateAuctionCancellation(auction: AuctionEntity, requesterId: string): void {
  if (requesterId !== auction.ownerId) {
    throw Errors.forbidden("Only the owner can cancel the auction");
  }
  const cancellableStatuses: AUCTION_STATUS[] = ["ACTIVE", "SCHEDULED"];
  if (!cancellableStatuses.includes(auction.status)) {
    throw Errors.badRequest(`Cannot cancel an auction while its status is ${auction.status}`);
  }
}
