import { validatePagination } from "@common/rules/pagination.rules.js";
import { AuctionEntity } from "../domain/auction.entity.js";
import {
  validateAuctionCancellation,
  validateAuctionCreate,
  validateAuctionDeletion,
  validateAuctionUpdate,
  validateBid,
} from "../domain/auction.rules.js";
import {
  AUCTION_CATEGORY,
  AUCTION_STATUS,
  CreateAuctionInput,
  NewAuction,
  PlaceBidInput,
  UpdateAuctionInput,
} from "../domain/auction.types.js";
import { PrismaAuctionRepository } from "../repositories/auction.prisma.repository.js";
import { PUBLIC_AUCTION_STATUSES } from "../dto/requests/paginaton.dto.js";
import { Errors } from "@common/utils/errors.js";

export class AuctionService {
  constructor(private readonly auctionRepository: PrismaAuctionRepository) {}

  async createAuction(data: CreateAuctionInput, ownerId: string): Promise<AuctionEntity> {
    const terms = validateAuctionCreate(data, new Date());

    const newAuction: NewAuction = {
      ownerId,
      title: data.title,
      description: data.description ?? "",
      category: data.category,
      images: data.images,
      status: data.status,
      ...terms, // startingPrice, bidStep (defaulted), reservePrice (null), dates, extensions
    };

    return this.auctionRepository.create(newAuction);
  }

  private async findAuctionOrThrow(id: string): Promise<AuctionEntity> {
    const auction = await this.auctionRepository.findById(id);
    if (!auction) throw Errors.notFound("Auction not found");
    return auction;
  }

  async getAuctionById(id: string, requesterId: string): Promise<AuctionEntity> {
    const auction = await this.findAuctionOrThrow(id);
    const isOwner = requesterId !== undefined && auction.ownerId === requesterId;

    if (auction.status === "DRAFT" && !isOwner) {
      throw Errors.notFound("Auction not found");
    }
    return auction;
  }

  async placeBid(input: PlaceBidInput): Promise<AuctionEntity> {
    const auction = await this.findAuctionOrThrow(input.auctionId);
    if (!auction) {
      throw Errors.notFound("Auction not found");
    }
    const now = new Date();

    // Check business rules
    validateBid(auction, input.bidderId, input.amount, now);

    // Save the bid
    const updatedAuction = await this.auctionRepository.updateBid(
      auction,
      input.bidderId,
      input.amount,
      now,
    );

    if (!updatedAuction) {
      throw Errors.conflict("Auction changed. Please try again.");
    }

    return updatedAuction;
  }

  async updateAuction(
    id: string,
    data: UpdateAuctionInput,
    requesterId: string,
  ): Promise<AuctionEntity> {
    const auction = await this.findAuctionOrThrow(id);

    validateAuctionUpdate(auction, data, requesterId);

    return this.auctionRepository.update(id, data);
  }

  async findPaginated(
    limit: number,
    offset: number,
    category?: AUCTION_CATEGORY,
    statuses?: AUCTION_STATUS[],
    search?: string,
  ): Promise<{ items: AuctionEntity[]; total: number }> {
    validatePagination(limit, offset);
    const validStatuses = statuses?.filter((s) => PUBLIC_AUCTION_STATUSES.includes(s));

    const allowedStatuses: AUCTION_STATUS[] =
      validStatuses && validStatuses.length > 0 ? validStatuses : PUBLIC_AUCTION_STATUSES;
    return this.auctionRepository.findPaginated(limit, offset, allowedStatuses, category, search);
  }

  async getMyAuctions(
    userId: string,
    limit: number,
    offset: number,
    statuses?: AUCTION_STATUS[],
    category?: AUCTION_CATEGORY,
    search?: string,
  ): Promise<{ items: AuctionEntity[]; total: number }> {
    validatePagination(limit, offset);

    return this.auctionRepository.myAuctions(
      userId,
      limit,
      offset,
      statuses ?? [],
      category,
      search,
    );
  }

  async deleteAuction(id: string, requesterId: string): Promise<void> {
    const auction = await this.findAuctionOrThrow(id);

    validateAuctionDeletion(auction, requesterId);

    await this.auctionRepository.softDelete(id);
  }

  async cancelAuction(id: string, requesterId: string): Promise<AuctionEntity> {
    const auction = await this.findAuctionOrThrow(id);

    validateAuctionCancellation(auction, requesterId);

    return this.auctionRepository.updateStatus(id, "CANCELLED");
  }
}
