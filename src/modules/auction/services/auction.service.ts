import { AuctionEntity } from "../domain/auction.entity.js";
import { validateBid } from "../domain/auction.rules.js";
import { CreateAuctionInput, PlaceBidInput } from "../domain/auction.types.js";
import { PrismaAuctionRepository } from "../repositories/auction.prisma.repository.js";

export class AuctionService {
  constructor(private readonly auctionRepository: PrismaAuctionRepository) {}

  async createAuction(data: CreateAuctionInput): Promise<AuctionEntity> {
    if (data.endTime <= data.startTime) {
      throw new Error("End time must be after start time");
    }
    return this.auctionRepository.create(data);
  }

  async getAuctionById(id: string): Promise<AuctionEntity> {
    const auction = await this.auctionRepository.findById(id);
    if (!auction) {
      throw new Error("Auction not found");
    }
    return auction;
  }

  async placeBid(input: PlaceBidInput): Promise<AuctionEntity> {
    const auction = await this.getAuctionById(input.auctionId);
    if (!auction) {
      throw new Error("Auction not found");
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
      throw new Error("Auction changed. Please try again.");
    }

    return updatedAuction;
  }
}
