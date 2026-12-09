import { Prisma, Auction as PrismaAuction } from "@generated/prisma/client.js";
import { AuctionEntity } from "../domain/auction.entity.js";
import { NewAuction, UpdateAuctionInput } from "../domain/auction.types.js";
import {
  AuctionResponseDto,
  OwnerAuctionResponseDto,
} from "../dto/responses/auction-response.dto.js";

// Type helper for Prisma Auction with optional user relations
type PrismaAuctionWithUsers = PrismaAuction & {
  owner?: { id: string; name: string | null };
  highestBidder?: { id: string; name: string | null } | null;
  winner?: { id: string; name: string | null } | null;
};

export class AuctionMapper {
  // Database -> Domain
  static toDomainEntity(prismaAuction: PrismaAuctionWithUsers): AuctionEntity {
    return {
      id: prismaAuction.id,
      title: prismaAuction.title,
      description: prismaAuction.description,
      category: prismaAuction.category,
      images: prismaAuction.images,

      isFeatured: prismaAuction.isFeatured,
      status: prismaAuction.status,

      startingPrice: prismaAuction.startingPrice,
      bidStep: prismaAuction.bidStep,
      reservePrice: prismaAuction.reservePrice,
      currentBid: prismaAuction.currentBid,
      bidCount: prismaAuction.bidCount,

      startTime: new Date(prismaAuction.startTime),
      endTime: new Date(prismaAuction.endTime),

      extensionWindowSecs: prismaAuction.extensionWindowSecs,
      extensionSecs: prismaAuction.extensionSecs,

      winnerId: prismaAuction.winnerId,
      ownerId: prismaAuction.ownerId,
      highestBidderId: prismaAuction.highestBidderId,

      owner: prismaAuction.owner,
      highestBidder: prismaAuction.highestBidder,
      winner: prismaAuction.winner,

      version: prismaAuction.version,
      createdAt: new Date(prismaAuction.createdAt),
      updatedAt: new Date(prismaAuction.updatedAt),
      deletedAt: prismaAuction.deletedAt ? new Date(prismaAuction.deletedAt) : null,
    };
  }

  // Domain -> Database
  static toPersistence(data: NewAuction): Prisma.AuctionUncheckedCreateInput {
    return {
      title: data.title,
      description: data.description ?? null,
      category: data.category,
      images: data.images ?? [],

      // isFeatured: data.isFeatured ?? false,
      status: data.status,

      startingPrice: data.startingPrice,
      bidStep: data.bidStep,
      reservePrice: data.reservePrice ?? null,

      startTime: data.startTime,
      endTime: data.endTime,

      extensionWindowSecs: data.extensionWindowSecs,
      extensionSecs: data.extensionSecs,

      ownerId: data.ownerId,
    };
  }

  static toUpdatePersistence(data: UpdateAuctionInput): Prisma.AuctionUncheckedUpdateInput {
    return {
      ...(data.title !== undefined && { title: data.title }),
      ...(data.description !== undefined && { description: data.description }),
      ...(data.category !== undefined && { category: data.category }),
      ...(data.images !== undefined && { images: data.images }),
      ...(data.isFeatured !== undefined && { isFeatured: data.isFeatured }),
      ...(data.status !== undefined && { status: data.status }),
      ...(data.startingPrice !== undefined && { startingPrice: data.startingPrice }),
      ...(data.bidStep !== undefined && { bidStep: data.bidStep }),
      ...(data.reservePrice !== undefined && { reservePrice: data.reservePrice }),
      ...(data.startTime !== undefined && { startTime: data.startTime }),
      ...(data.endTime !== undefined && { endTime: data.endTime }),
      ...(data.extensionWindowSecs !== undefined && {
        extensionWindowSecs: data.extensionWindowSecs,
      }),
      ...(data.extensionSecs !== undefined && { extensionSecs: data.extensionSecs }),
    };
  }

  // Domain -> API Response
  static toResponse(
    auction: AuctionEntity,
    requesterId?: string,
  ): AuctionResponseDto | OwnerAuctionResponseDto {
    const isOwner = requesterId !== undefined && auction.ownerId === requesterId;

    const baseResponse: AuctionResponseDto = {
      id: auction.id,
      title: auction.title,
      description: auction.description,
      category: auction.category,
      images: auction.images,

      isFeatured: auction.isFeatured,
      status: auction.status,

      startingPrice: auction.startingPrice,
      bidStep: auction.bidStep,
      currentBid: auction.currentBid,
      bidCount: auction.bidCount,
      hasReserve: auction.reservePrice !== null,

      startTime: auction.startTime,
      endTime: auction.endTime,

      extensionWindowSecs: auction.extensionWindowSecs,
      extensionSecs: auction.extensionSecs,

      ownerId: auction.ownerId,
      winnerId: auction.winnerId,
      highestBidderId: auction.highestBidderId,

      owner: auction.owner ?? { id: auction.ownerId, name: null },
      highestBidder: auction.highestBidder ?? null,
      winner: auction.winner ?? null,

      createdAt: auction.createdAt,
    };

    if (isOwner) {
      const ownerResponse: OwnerAuctionResponseDto = {
        ...baseResponse,
        reservePrice: auction.reservePrice,
        updatedAt: auction.updatedAt,
      };
      return ownerResponse;
    }

    return baseResponse;
  }

  // Batch helper for list endpoints

  static toResponseList(
    auctions: AuctionEntity[],
    requesterId?: string,
  ): (AuctionResponseDto | OwnerAuctionResponseDto)[] {
    return auctions.map((auction) => this.toResponse(auction, requesterId));
  }
}
