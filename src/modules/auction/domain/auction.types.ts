export type AUCTION_STATUS =
  | "DRAFT"
  | "SCHEDULED"
  | "ACTIVE"
  | "ENDED"
  | "SUSPENDED"
  | "UNSOLD"
  | "PENDING_PAYMENT"
  | "COMPLETED"
  | "CANCELLED"
  | "DISPUTED"
  | "REFUNDED";
export type AUCTION_CATEGORY = "ELECTRONICS" | "ART" | "VEHICLES" | "COLLECTIBLES" | "OTHER";

export const ALL_AUCTION_STATUSES: AUCTION_STATUS[] = [
  "DRAFT",
  "SCHEDULED",
  "ACTIVE",
  "ENDED",
  "SUSPENDED",
  "UNSOLD",
  "PENDING_PAYMENT",
  "COMPLETED",
  "CANCELLED",
  "DISPUTED",
  "REFUNDED",
];

export const AUCTION_CATEGORIES = [
  "ELECTRONICS",
  "ART",
  "VEHICLES",
  "COLLECTIBLES",
  "OTHER",
] as const satisfies readonly AUCTION_CATEGORY[];

export type CreatableStatus = "DRAFT" | "SCHEDULED";

export const CREATE_AUCTION_STATUSES: CreatableStatus[] = ["DRAFT", "SCHEDULED"];

export interface CreateAuctionInput {
  title: string;
  description?: string;
  category: AUCTION_CATEGORY;
  images: string[];
  status: CreatableStatus; // narrowed, so no `as any` in the validator
  startingPrice: number;
  bidStep?: number;
  reservePrice?: number | null;
  startTime: Date;
  endTime: Date;
  extensionWindowSecs?: number;
  extensionSecs?: number;
}

// What the repository receives: complete, normalized, server-controlled
export interface NewAuction {
  ownerId: string;
  title: string;
  description: string;
  category: AUCTION_CATEGORY;
  images: string[];
  status: CreatableStatus;
  startingPrice: number;
  bidStep: number;
  reservePrice: number | null;
  startTime: Date;
  endTime: Date;
  extensionWindowSecs: number;
  extensionSecs: number;
}

export interface UpdateAuctionInput {
  title?: string;
  description?: string;
  category?: AUCTION_CATEGORY;
  images?: string[];
  isFeatured?: boolean;
  status?: AUCTION_STATUS;
  startingPrice?: number;
  bidStep?: number;
  reservePrice?: number | null;
  startTime?: Date;
  endTime?: Date;
  extensionWindowSecs?: number;
  extensionSecs?: number;
}

// What placeBid() produces, so the repository can persist it as a Bid row
export interface PlaceBidInput {
  auctionId: string;
  bidderId: string;
  amount: number;
}
export interface PlacedBid extends PlaceBidInput {
  placedAt: Date;
}
