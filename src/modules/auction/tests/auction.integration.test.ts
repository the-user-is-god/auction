import { describe, it, expect, beforeEach, afterAll } from "vitest";
import request from "supertest";
import { prisma } from "@infrastructure/db.js";
import app from "../../../app.js";

describe("Auction API (Integration Tests)", () => {
  // 1. Wipe tables in reverse dependency order before each test
  beforeEach(async () => {
    await prisma.bid.deleteMany();
    await prisma.auction.deleteMany();
    await prisma.session.deleteMany();
    await prisma.user.deleteMany();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("POST /api/v1/auction - should create an auction in the real database", async () => {
    const agent = request.agent(app);

    // 1. Register & login a real user so auth.middleware sees a valid session/cookie
    await agent.post("/api/v1/auth/register").send({
      email: "seller@example.com",
      password: "Password123!",
      name: "Walkman Seller",
    });

    await agent.post("/api/v1/auth/login").send({
      email: "seller@example.com",
      password: "Password123!",
    });

    // Grab the created user ID from the database (or login response)
    const owner = await prisma.user.findUniqueOrThrow({
      where: { email: "seller@example.com" },
    });

    const payload = {
      title: "Vintage 1978 Sony Walkman TPS-L2",
      description: "Original first-generation Sony Walkman in working condition.",
      category: "ELECTRONICS",
      images: ["https://example.com", "https://example.com"],
      ownerId: owner.id,
      startingPrice: 250,
      bidStep: 15,
      reservePrice: 400,
      startTime: new Date(Date.now() + 60_000).toISOString(),
      endTime: new Date(Date.now() + 86_400_000).toISOString(),
      extensionWindowSecs: 300,
      extensionSecs: 120,
    };

    // 2. Send request using the authenticated agent (automatically includes cookies)
    // If your app uses Bearer tokens instead of cookies, add:
    // .set("Authorization", `Bearer ${loginRes.body.accessToken}`)
    const response = await agent.post("/api/v1/auction").send(payload);

    expect(response.status).toBe(201);
  });

  it("POST /api/v1/auction/:id/bids - should save a real bid and update currentPrice", async () => {
    // 1. Seed owner directly in DB
    const owner = await prisma.user.create({
      data: {
        email: "owner@example.com",
        password: "hashed-password",
        name: "Owner",
      },
    });

    // 2. Register & login the bidder via request.agent so cookies are stored
    const bidderAgent = request.agent(app);
    await bidderAgent.post("/api/v1/auth/register").send({
      email: "bidder@example.com",
      password: "Password123!",
      name: "Bidder",
    });
    await bidderAgent.post("/api/v1/auth/login").send({
      email: "bidder@example.com",
      password: "Password123!",
    });

    const bidder = await prisma.user.findUniqueOrThrow({
      where: { email: "bidder@example.com" },
    });

    // 3. Seed an ACTIVE auction matching your real schema
    const auction = await prisma.auction.create({
      data: {
        title: "Vintage 1978 Sony Walkman TPS-L2",
        description: "Original first-generation Sony Walkman.",
        category: "ELECTRONICS",
        images: ["https://example.com"],
        ownerId: owner.id,
        status: "ACTIVE",
        startingPrice: 250,
        currentBid: 250,
        bidStep: 15,
        reservePrice: 400,
        startTime: new Date(Date.now() - 60_000),
        endTime: new Date(Date.now() + 60_000),
        extensionWindowSecs: 300,
        extensionSecs: 120,
      },
    });

    // 4. Fire the bid using bidderAgent (not raw request(app))
    const response = await bidderAgent.post(`/api/v1/auction/${auction.id}/bids`).send({
      bidderId: bidder.id,
      amount: 265,
    });

    // 5. Assert HTTP response (Note: check if your bid endpoint returns 200 or 201)
    expect(response.status).toBe(200);

    // 6. Assert real database state updated properly
    const dbAuction = await prisma.auction.findUnique({
      where: { id: auction.id },
    });
    expect(dbAuction?.currentBid).toBe(265);
  });
});
