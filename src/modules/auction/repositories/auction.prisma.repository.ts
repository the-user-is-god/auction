import { PrismaClient } from "@generated/prisma/client.js";
import { AuctionRepository } from "./auction.repository.js";
import {
  AUCTION_CATEGORY,
  AUCTION_STATUS,
  CreateAuctionInput,
  UpdateAuctionInput,
} from "../domain/auction.types.js";
import { AuctionEntity } from "../domain/auction.entity.js";
import { AuctionMapper } from "../mappers/auction.mapper.js";
import { AuctionWhereInput } from "@generated/prisma/models.js";

const participantSelect = {
  select: { id: true, name: true },
} as const;
export class PrismaAuctionRepository implements AuctionRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async create(data: CreateAuctionInput): Promise<AuctionEntity> {
    const auction = await this.prisma.auction.create({
      data: AuctionMapper.toPersistence(data),
      include: {
        owner: participantSelect,
      },
    });

    return AuctionMapper.toDomainEntity(auction);
  }

  async findById(id: string): Promise<AuctionEntity | null> {
    const auction = await this.prisma.auction.findUnique({
      where: { id, deletedAt: null },
      include: {
        owner: participantSelect,
        highestBidder: participantSelect,
        winner: participantSelect,
      },
    });

    return auction ? AuctionMapper.toDomainEntity(auction) : null;
  }

  async updateBid(
    auction: AuctionEntity,
    bidderId: string,
    amount: number,
    now: Date,
  ): Promise<AuctionEntity | null> {
    // Calculate anti-sniping extension if bid lands inside the window
    const timeRemainingMs = auction.endTime.getTime() - now.getTime();
    const extensionWindowMs = auction.extensionWindowSecs * 1000;
    const shouldExtend = auction.extensionWindowSecs > 0 && timeRemainingMs <= extensionWindowMs;

    const newEndTime = shouldExtend
      ? new Date(auction.endTime.getTime() + auction.extensionSecs * 1000)
      : auction.endTime;

    return this.prisma.$transaction(async (tx) => {
      const result = await tx.auction.updateMany({
        where: {
          id: auction.id,
          status: "ACTIVE",
          currentBid: auction.currentBid,
          version: auction.version,
          deletedAt: null,
          startTime: { lte: now },
          endTime: { gt: now },
        },

        data: {
          currentBid: amount,
          highestBidderId: bidderId,
          bidCount: { increment: 1 },
          version: { increment: 1 },
          endTime: newEndTime,
        },
      });

      // Another bidder may have updated it first.
      if (result.count === 0) {
        return null;
      }

      await tx.bid.create({
        data: {
          auctionId: auction.id,
          bidderId,
          amount,
        },
      });

      const updated = await tx.auction.findUnique({
        where: { id: auction.id },
        include: {
          owner: participantSelect,
          highestBidder: participantSelect,
          winner: participantSelect,
        },
      });

      return updated ? AuctionMapper.toDomainEntity(updated) : null;
    });
  }

  async update(id: string, data: UpdateAuctionInput): Promise<AuctionEntity> {
    const updatedAuction = await this.prisma.auction.update({
      where: { id },
      data: AuctionMapper.toUpdatePersistence(data),
      include: {
        owner: participantSelect,
        highestBidder: participantSelect,
        winner: participantSelect,
      },
    });

    return AuctionMapper.toDomainEntity(updatedAuction);
  }

  // auction.repository.ts
  async findPaginated(
    limit: number,
    offset: number,
    statuses: AUCTION_STATUS[],
    category?: AUCTION_CATEGORY,
    search?: string,
    ownerId?: string,
  ): Promise<{ items: AuctionEntity[]; total: number }> {
    const where: AuctionWhereInput = {
      deletedAt: null,
      ...(statuses?.length && { status: { in: statuses } }),
      ...(category && { category }),
      ...(ownerId && { ownerId }),
      ...(search && {
        OR: [
          { title: { contains: search, mode: "insensitive" } },
          { description: { contains: search, mode: "insensitive" } },
        ],
      }),
    };

    const [auctions, total] = await this.prisma.$transaction([
      this.prisma.auction.findMany({
        where,
        take: limit,
        skip: offset,
        // Tie-breaker added so rows with identical timestamps don't jump pages
        orderBy: [{ createdAt: "desc" }, { id: "asc" }],
        include: {
          owner: participantSelect,
          highestBidder: participantSelect,
          winner: participantSelect,
        },
      }),
      this.prisma.auction.count({ where }),
    ]);

    return {
      items: auctions.map(AuctionMapper.toDomainEntity),
      total,
    };
  }

  async myAuctions(
    ownerId: string,
    limit: number,
    offset: number,
    statuses: AUCTION_STATUS[],
    category?: AUCTION_CATEGORY,
    search?: string,
  ): Promise<{ items: AuctionEntity[]; total: number }> {
    return this.findPaginated(limit, offset, statuses, category, search, ownerId);
  }

  async softDelete(id: string): Promise<void> {
    await this.prisma.auction.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
  }

  async updateStatus(id: string, status: AUCTION_STATUS): Promise<AuctionEntity> {
    const updatedAuction = await this.prisma.auction.update({
      where: { id },
      data: { status },
      include: {
        owner: participantSelect,
        highestBidder: participantSelect,
        winner: participantSelect,
      },
    });

    return AuctionMapper.toDomainEntity(updatedAuction);
  }
}
