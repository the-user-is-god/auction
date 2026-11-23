import { prisma } from "@infrastructure/db.js";
import { PrismaAuctionRepository } from "../repositories/auction.prisma.repository.js";
import { AuctionService } from "../services/auction.service.js";

export function createAuctionModule() {
  const auctionRepository = new PrismaAuctionRepository(prisma);

  const auctionService = new AuctionService(auctionRepository);

  return {
    auctionService,
    // You can return controller methods or controller instances here
  };
}

export const { auctionService } = createAuctionModule();
