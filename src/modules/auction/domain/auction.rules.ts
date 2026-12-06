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
    throw new Error("Auction is not active");
  }

  if (now < auction.startTime || now >= auction.endTime) {
    throw new Error("Auction is not open");
  }

  if (bidderId === auction.ownerId) {
    throw new Error("Owner cannot bid on their auction");
  }

  const minimumBid = getMinimumBid(auction);

  if (amount < minimumBid) {
    throw new Error(`Minimum bid is ${minimumBid}`);
  }
}

export function validateAuctionUpdate(auction: AuctionEntity, data: UpdateAuctionInput): void {
  // 1. Block all edits unless the auction is currently DRAFT or SCHEDULED
  const editableStatuses: AUCTION_STATUS[] = ["DRAFT", "SCHEDULED"];
  if (!editableStatuses.includes(auction.status)) {
    throw new Error(`Cannot edit an auction while its status is ${auction.status}`);
  }

  // 2. Validate user-initiated status transitions (only DRAFT <-> SCHEDULED)
  if (data.status !== undefined && data.status !== auction.status) {
    const isValidTransition =
      (auction.status === "DRAFT" && data.status === "SCHEDULED") ||
      (auction.status === "SCHEDULED" && data.status === "DRAFT");

    if (!isValidTransition) {
      throw new Error(`Invalid status transition from ${auction.status} to ${data.status}`);
    }
  }

  // 3. Validate numeric constraints
  if (data.startingPrice !== undefined && data.startingPrice < 0) {
    throw new Error("Starting price cannot be negative");
  }

  if (data.bidStep !== undefined && data.bidStep <= 0) {
    throw new Error("Bid step must be positive");
  }

  const effectiveStartingPrice = data.startingPrice ?? auction.startingPrice;
  const effectiveReservePrice =
    data.reservePrice !== undefined ? data.reservePrice : auction.reservePrice;

  if (effectiveReservePrice !== null && effectiveReservePrice < effectiveStartingPrice) {
    throw new Error("Reserve price cannot be lower than the starting price");
  }

  // 4. Validate dates using fallback values from the existing auction
  const now = new Date();
  const effectiveStartTime = data.startTime ?? auction.startTime;
  const effectiveEndTime = data.endTime ?? auction.endTime;

  if (data.startTime !== undefined && data.startTime < now) {
    throw new Error("Start time cannot be in the past");
  }

  if (effectiveEndTime <= effectiveStartTime) {
    throw new Error("End time must be after start time");
  }

  // 5. Ensure scheduling requires a future start time (even if startTime wasn't in the update payload)
  if (data.status === "SCHEDULED" && effectiveStartTime <= now) {
    throw new Error("Cannot schedule an auction with a start time in the past");
  }
}
