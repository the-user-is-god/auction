import { Errors } from "@common/utils/errors.js";
import { AuctionEntity } from "./auction.entity.js";
import { AUCTION_STATUS, CreateAuctionInput, UpdateAuctionInput } from "./auction.types.js";

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

export const AUCTION_RULES = {
  MIN_DURATION_MS: HOUR,
  MAX_DURATION_MS: 30 * DAY,
  MAX_LEAD_TIME_MS: 90 * DAY, // how far ahead startTime may be
  START_TOLERANCE_MS: 60 * 1000, // clock skew / latency
  MAX_PRICE: 1_000_000_000,
} as const;

export type AuctionTerms = {
  startingPrice: number;
  bidStep: number;
  reservePrice: number | null;
  startTime: Date;
  endTime: Date;
  extensionWindowSecs: number;
  extensionSecs: number;
};

export const defaultBidStep = (startingPrice: number) =>
  Math.max(1, Math.round(startingPrice * 0.05));

export function validateAuctionTerms(
  t: AuctionTerms,
  now: Date,
  opts: { requireFutureStart: boolean },
): void {
  const R = AUCTION_RULES;

  if (t.startingPrice <= 0 || t.startingPrice > R.MAX_PRICE)
    throw Errors.badRequest("Invalid starting price");
  if (t.bidStep <= 0 || t.bidStep > t.startingPrice)
    throw Errors.badRequest("Bid step must be positive and not exceed the starting price");
  if (t.reservePrice !== null && t.reservePrice < t.startingPrice)
    throw Errors.badRequest("Reserve price cannot be lower than the starting price");

  const duration = t.endTime.getTime() - t.startTime.getTime();
  if (duration <= 0) throw Errors.badRequest("End time must be after start time");
  if (duration < R.MIN_DURATION_MS) throw Errors.badRequest("Auction must last at least 1 hour");
  if (duration > R.MAX_DURATION_MS)
    throw Errors.badRequest("Auction cannot last more than 30 days");

  // anti-sniping extension: both on or both off
  const hasWindow = t.extensionWindowSecs > 0;
  const hasExtension = t.extensionSecs > 0;
  if (hasWindow !== hasExtension)
    throw Errors.badRequest("Extension window and extension time must be set together");
  if (hasWindow && t.extensionWindowSecs * 1000 >= duration)
    throw Errors.badRequest("Extension window must be shorter than the auction");

  if (opts.requireFutureStart) {
    if (t.startTime.getTime() < now.getTime() - R.START_TOLERANCE_MS)
      throw Errors.badRequest("Start time cannot be in the past");
    if (t.startTime.getTime() - now.getTime() > R.MAX_LEAD_TIME_MS)
      throw Errors.badRequest("Start time is too far in the future");
  }
}

const CREATABLE_STATUSES = ["DRAFT", "SCHEDULED"] as const;

export function validateAuctionCreate(data: CreateAuctionInput, now: Date): AuctionTerms {
  if (!CREATABLE_STATUSES.includes(data.status as any))
    throw Errors.badRequest("New auctions must be DRAFT or SCHEDULED");

  const terms: AuctionTerms = {
    startingPrice: data.startingPrice,
    bidStep: data.bidStep ?? defaultBidStep(data.startingPrice),
    reservePrice: data.reservePrice ?? null,
    startTime: data.startTime,
    endTime: data.endTime,
    extensionWindowSecs: data.extensionWindowSecs ?? 0,
    extensionSecs: data.extensionSecs ?? 0,
  };

  // Drafts can be incomplete in time; they're re-validated strictly when scheduled
  validateAuctionTerms(terms, now, { requireFutureStart: data.status === "SCHEDULED" });
  return terms;
}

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
