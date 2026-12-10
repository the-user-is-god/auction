import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuctionService } from "../services/auction.service.js";
import { PrismaAuctionRepository } from "../repositories/auction.prisma.repository.js";
import { AuctionEntity } from "../domain/auction.entity.js";
import { CreateAuctionInput } from "../domain/auction.types.js";

describe("AuctionService Unit Tests", () => {
  let service: AuctionService;
  let mockRepository: any;

  // Reusable valid input matching your exact payload
  const baseCreateInput: CreateAuctionInput = {
    title: "Vintage 1978 Sony Walkman TPS-L2",
    description: "Original first-generation Sony Walkman in working condition.",
    category: "ELECTRONICS",
    status: "SCHEDULED",
    images: ["https://example.com", "https://example.com"],

    // ownerId: "550e8400-e29b-41d4-a716-446655440000",
    startingPrice: 250,
    bidStep: 15,
    reservePrice: 400,
    startTime: new Date("2027-01-24T10:00:00.000Z"),
    endTime: new Date("2027-02-01T10:00:00.000Z"),
    extensionWindowSecs: 300,
    extensionSecs: 120,
  };

  beforeEach(() => {
    mockRepository = {
      create: vi.fn(),
      findById: vi.fn(),
      updateBid: vi.fn(),
    };
    service = new AuctionService(mockRepository as unknown as PrismaAuctionRepository);

    // Clear any spies/mocks from previous tests
    vi.restoreAllMocks();
  });

  describe("createAuction", () => {
    it("should throw an error if endTime is before startTime", async () => {
      const invalidInput: CreateAuctionInput = {
        ...baseCreateInput,
        startTime: new Date("2026-12-01T10:00:00.000Z"),
        endTime: new Date("2026-11-24T10:00:00.000Z"), // Before startTime
      };
      await expect(
        service.createAuction(invalidInput, "550e8400-e29b-41d4-a716-446655440000"),
      ).rejects.toThrow("End time must be after start time");

      // Prove we never wasted a database call
      expect(mockRepository.create).not.toHaveBeenCalled();
    });

    it("should create and return the auction when dates are valid", async () => {
      const fakeCreatedAuction = {
        id: "auc-1",
        // status: "SCHEDULED",
        currentPrice: baseCreateInput.startingPrice,
        ...baseCreateInput,
      } as unknown as AuctionEntity;

      mockRepository.create.mockResolvedValue(fakeCreatedAuction);

      const result = await service.createAuction(
        baseCreateInput,
        "550e8400-e29b-41d4-a716-446655440000",
      );

      expect(mockRepository.create).toHaveBeenCalledWith({
        ...baseCreateInput,
        ownerId: "550e8400-e29b-41d4-a716-446655440000",
      });
      expect(result).toEqual(fakeCreatedAuction);
    });
  });

  describe("placeBid", () => {
    const activeFakeAuction = {
      id: "auc-1",
      status: "ACTIVE",
      ownerId: "550e8400-e29b-41d4-a716-446655440000", // Different from bidderId ("user-1")
      startingPrice: 250,
      currentPrice: 250,
      bidStep: 15,
      highestBidderId: null,
      startTime: new Date(Date.now() - 60_000), // Started 1 min ago
      endTime: new Date(Date.now() + 60_000), // Ends in 1 min
    } as unknown as AuctionEntity;

    it("should throw an error if auction does not exist", async () => {
      // Simulate DB returning null
      mockRepository.findById.mockResolvedValue(null);

      await expect(
        service.placeBid({ auctionId: "missing-id", bidderId: "user-1", amount: 100 }),
      ).rejects.toThrow("Auction not found");
    });

    it("should throw concurrency error if updateBid returns null", async () => {
      mockRepository.findById.mockResolvedValue(activeFakeAuction);

      // Bypass business rules validation so we can test the repository conflict
      //   vi.spyOn(auctionRules, "validateBid").mockImplementation(() => {});

      // Simulate optimistic locking failure (someone else bid 1ms before)
      mockRepository.updateBid.mockResolvedValue(null);

      await expect(
        service.placeBid({ auctionId: "auc-1", bidderId: "user-1", amount: 100 }),
      ).rejects.toThrow("Auction changed. Please try again.");
    });

    it("should successfully place a bid and return updated auction", async () => {
      const updatedAuction = {
        ...activeFakeAuction,
        currentPrice: 265,
        highestBidderId: "user-1",
      } as unknown as AuctionEntity;

      mockRepository.findById.mockResolvedValue(activeFakeAuction);
      //   const validateSpy = vi.spyOn(auctionRules, "validateBid").mockImplementation(() => {});
      mockRepository.updateBid.mockResolvedValue(updatedAuction);

      const result = await service.placeBid({
        auctionId: "auc-1",
        bidderId: "user-1",
        amount: 265,
      });

      //   expect(validateSpy).toHaveBeenCalled();
      expect(mockRepository.updateBid).toHaveBeenCalledWith(
        activeFakeAuction,
        "user-1",
        265,
        expect.any(Date),
      );
      expect(result).toEqual(updatedAuction);
    });
  });
});
