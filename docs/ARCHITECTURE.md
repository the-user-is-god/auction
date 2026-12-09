# Architecture & Current State

## 1. Architecture & Layer Responsibilities

### Runtime and request lifecycle

`src/server.ts` awaits `connectDB()` and then listens on `ENV.PORT`; `src/config/shutdown.ts` closes the HTTP server and Prisma on `SIGTERM`/`SIGINT`. `src/app.ts` assembles the Express app in this order:

1. `applySecurityMiddlewares`: request ID (`x-request-id`), Helmet, CORS, and global rate limiting. CORS allows configured comma-separated `ALLOWED_ORIGINS`, credentials, methods GET/POST/PUT/DELETE/PATCH, and headers `Content-Type`, `Authorization`, `x-request-id`.
2. JSON and URL-encoded body parsers (100 KB), cookie parser, then Morgan-to-Pino request logging. Pino is structured JSON outside development and uses `pino-pretty` in development.
3. Routers mounted under `/api/v1/auth`, `/api/v1/user`, `/api/v1/auction`, and `/api/v1/health`, plus `/` liveness-style root response.
4. `notFound`, then `globalErrorHandler`.

Routes compose auth and Zod validation middleware before controller handlers. Async module controllers generally use `asyncHandler`, which forwards rejected promises to Express error handling. Controllers translate HTTP inputs, call services, map domain entities to response DTOs, and use `ApiResponse`; services apply domain rules and call repositories; repositories persist via Prisma and mappers translate between Prisma records and domain entities. Health uses a class controller and mapper but the same service/repository separation.

### Folder and dependency conventions

- `src/modules/<feature>/`: feature-owned routes, controllers, services, repositories, domain types/entities/rules, DTOs, mappers, factories, and tests. Auth and users currently use flatter layouts than auction and health.
- `src/common/`: cross-cutting middleware, errors, constants, interfaces, request types, and utilities. TS path aliases are declared in `tsconfig.json` and mirrored in `vitest.config.ts`; Node ESM imports use `.js` suffixes.
- `src/infrastructure/`: Prisma client/pool, base repository, security providers, email provider/retry wrapper, and event emitter/listeners.
- `src/config/`: validated environment, Resend client, and graceful shutdown. `src/generated/prisma/` is the generated Prisma client.

Instantiation is manual constructor injection rather than a DI container. Feature factories create repositories/services and export singleton instances: `createAuctionModule()` injects the shared `prisma` into `PrismaAuctionRepository`; `createAuthModule()` creates auth/session repositories, `BcryptHasher`, `CryptoJwtTokenService`, `NodeEventEmitter`, and email listeners; user and health factories similarly wire their services. Some repositories (auth, session, user, health) import the shared Prisma singleton directly, so the injection boundary is not uniform. `BaseRepository` provides basic CRUD mapping but feature repositories bypass or extend it for custom queries.

### Errors and response envelopes

`Errors` in `src/common/utils/errors.ts` creates operational `AppError`s for 400/401/403/404/409/429/500; `AppError.status` is `fail` for 4xx and `error` otherwise. `globalErrorHandler` logs the error with request ID and method/URL, returns `{ success: false, status, message, requestId }`, and includes `stack` only in development. It clears auth cookies for 403 and clears the access cookie for 401 (also refresh cookie when URL contains `/auth/refresh`). Unknown thrown errors default to 500.

`ApiResponse.success(res, data, message, statusCode, extra)` returns `{ success: true, message, data, ...extra }`. Validation middleware is an exception: invalid Zod input responds directly with HTTP 400 and `{ status: "fail", message }`, without `success` or `requestId`. Health responses are purpose-specific DTOs rather than `ApiResponse` envelopes. The auction delete handler requests 204 through `ApiResponse.success`, which still attempts to send a JSON body.

## 2. Database Schema & Key Constraints

The PostgreSQL schema is `prisma/schema.prisma`; Prisma Client is generated into `src/generated/prisma` and instantiated with `@prisma/adapter-pg` in `src/infrastructure/db.ts`.

| Model | Fields and constraints | Relations / indexes |
| --- | --- | --- |
| `User` | UUID id; unique email; required password; nullable name; role defaults `USER`; `isVerified` and `isBanned` default false; nullable password-reset and email-verification token/expiry pairs. | Has sessions, bids, owned auctions (`AuctionOwner`), won auctions (`AuctionWinner`), and highest-bid auctions (`AuctionHighestBidder`). No explicit indexes beyond primary/unique keys. |
| `Session` | UUID id; `userId`; unique `tokenHash` and `jti`; `familyId`; optional user agent/IP; `isRevoked` defaults false; required expiry; `createdAt` defaults now. | Required user relation. Unique token hash/JTI are the only declared indexes. |
| `Auction` | UUID id; title/description; category; string-array images; `isFeatured` false; status `DRAFT`; starting price; `bidStep` 100; nullable reserve/current bid/highest bidder; `bidCount` 0; start/end timestamps; `extensionWindowSecs` and `extensionSecs` default 300; owner, optional winner; `version` 0; created/updated timestamps; nullable `deletedAt`. | Required owner; optional winner and highest bidder (highest bidder uses `onDelete: SetNull`); has bids. Indexes: `[status, endTime]`, `[category, status]`, `[ownerId]`, `[isFeatured, status]`. |
| `Bid` | UUID id; auction/bidder IDs; integer amount; `createdAt` defaults now. | Required bidder and auction; both use `onDelete: Cascade`. Indexes: `[auctionId, amount]`, `[bidderId]`. |

Enums: `Role = USER | ADMIN | MODERATOR`; `AuctionStatus = DRAFT | SCHEDULED | ACTIVE | ENDED | SUSPENDED | UNSOLD | PENDING_PAYMENT | COMPLETED | CANCELLED | DISPUTED | REFUNDED`; `AuctionCategory = ELECTRONICS | ART | VEHICLES | COLLECTIBLES | OTHER`.

Auction concurrency uses optimistic compare-and-swap in `PrismaAuctionRepository.updateBid`: conditional `updateMany` matches current status, `currentBid`, `version`, non-deleted state, and active time window; it increments `version`, and creates the bid in the same transaction. A zero-row update returns `null`, surfaced as 409. This protects concurrent bid writes, not arbitrary auction edits/status changes. Auction deletion is soft deletion via `deletedAt`; reads/lists in the auction repository filter `deletedAt: null`. No database uniqueness/check constraints enforce price, time, status-flow, or soft-delete rules.

## 3. Domain Rules & State Machines

### Auction status transitions

Only the following transitions are explicitly reachable through current auction service/controller operations:

| From | To | Actor / operation | Enforced checks |
| --- | --- | --- | --- |
| New | `DRAFT` or `SCHEDULED` | Authenticated creator, `POST /api/v1/auction` | Zod accepts only these statuses; `validateAuctionCreate` repeats this rule. Both validate terms. Draft skips future-start/lead-time checks; scheduled requires start no more than 60 seconds in the past and no more than 90 days ahead. |
| `DRAFT` | `SCHEDULED` | Owner, `PATCH /:auctionId` | Route Zod accepts `DRAFT`/`SCHEDULED`; `validateAuctionUpdate` allows only DRAFT↔SCHEDULED and requires future `startTime` when scheduling. |
| `SCHEDULED` | `DRAFT` | Owner, `PATCH /:auctionId` | Same owner/editable-state checks; remaining terms receive partial update checks only. |
| `ACTIVE` or `SCHEDULED` | `CANCELLED` | Owner, `PATCH /:auctionId/cancel` | `validateAuctionCancellation` checks owner and allowed source state. |

All other enum states (`ENDED`, `SUSPENDED`, `UNSOLD`, `PENDING_PAYMENT`, `COMPLETED`, `DISPUTED`, `REFUNDED`) have no implemented transition handler. There is no transition to `ACTIVE` or any close/settlement transition. Create and update do not independently check creator role or email verification; route auth only requires a valid non-banned user. `isFeatured` is owner-editable through the auction update schema; no admin-only route is present.

### Validation and auction terms

Request schemas live in `src/modules/auction/dto/requests/`; domain validation is in `src/modules/auction/domain/auction.rules.ts`. Zod checks payload shape and ranges (including URL arrays, date coercion, enums, and unknown-field rejection on updates). Domain validators add business rules. `validateAuctionCreate` sets default bid increment to `max(1, round(startingPrice * 5%))`, reserve to null, and extension window/extension to zero when omitted. `validateAuctionTerms` enforces starting price >0 and ≤1,000,000,000; bid step >0 and ≤starting price; reserve ≥starting price; duration >0 and between 1 hour and 30 days; extension window and extension either both enabled or both disabled; enabled window shorter than duration. Scheduled auctions additionally require a near/future start and max 90-day lead time.

`validateAuctionUpdate` checks owner, DRAFT/SCHEDULED editability, allowed DRAFT↔SCHEDULED transitions, nonnegative starting price, positive bid step, reserve versus effective starting price, ordered dates, no newly supplied past start, and future start when scheduling. It does not re-run all create constraints (e.g. max price, duration limits, extension pairing/window bounds, or bid step ≤ effective starting price). `validatePagination` is a separate non-Zod check with 1–20 limit and offset 0–1000; failures throw plain `Error` and therefore become 500s. Route Zod pagination schemas also enforce limit/offset, so normal HTTP requests are rejected earlier.

### Bidding, anti-sniping, and visibility

`validateBid` requires status `ACTIVE`, current time in `[startTime, endTime)`, bidder different from owner, and amount at least `startingPrice` when no current bid or `currentBid + bidStep` otherwise. The body schema requires a positive numeric amount. A bid is written transactionally with current bid, highest bidder, bid count, version, and possible end-time update. Anti-sniping extends when `endTime - now <= extensionWindowSecs * 1000`; the new end is the existing end plus `extensionSecs * 1000` (one extension per accepted qualifying bid).

Public list status is restricted to `SCHEDULED` and `ACTIVE` by `PUBLIC_AUCTION_STATUSES`; direct `GET /:auctionId` uses `optionalProtect` and hides DRAFT from non-owners as 404. Owners can retrieve their drafts by ID and through `/my-auctions`. `optionalProtect` treats missing, invalid, or expired access tokens as guest access. `AuctionMapper.toResponse` always exposes `hasReserve` rather than reserve amount; only the owner gets `reservePrice` and `updatedAt`. The base DTO includes owner, winner, highest-bidder IDs and participant summaries (so bidder identity is not hidden). Public list DTOs use the same mapper.

## 4. Implemented Endpoints & Middleware Map

All paths below include their mount prefix. “None” means no route-level auth middleware; global request/security middleware still applies. Validation references `validate(part, schema)`.

| Method and path | Auth | Validation | Handler |
| --- | --- | --- | --- |
| `POST /api/v1/auth/register` | None | body `registerSchema` | `register` |
| `POST /api/v1/auth/login` | None | body `loginSchema` | `login` |
| `GET /api/v1/auth/refresh` | None (refresh cookie used) | None | `refresh` |
| `GET /api/v1/auth/verify-email` | None | query `tokenQuerySchema` | `verifyEmail` |
| `POST /api/v1/auth/resend-verification` | None | body `resendEmailVerificationSchema` | `resendVerificationEmailController` |
| `POST /api/v1/auth/forgot-password` | None | body `forgotPasswordSchema` | `forgotPasswordController` |
| `POST /api/v1/auth/reset-password` | None | query `tokenQuerySchema`; body `resetPasswordSchema` | `resetPasswordController` |
| `GET /api/v1/auth/me` | `protect` | None | `me` |
| `POST /api/v1/auth/logout` | `protect` | None | `logout` |
| `PATCH /api/v1/user/profile` | `protect` (after body validation) | body `profileUpdateSchema` | `updateProfileController` |
| `POST /api/v1/auction` | `protect` | body `createAuctionSchema` | `createAuction` |
| `GET /api/v1/auction/my-auctions` | `protect` | query `myAuctionsQuerySchema` | `getMyAuctions` |
| `GET /api/v1/auction/:auctionId` | `optionalProtect` | params `auctionIdParamSchema` | `getAuctionById` |
| `GET /api/v1/auction` | None | query `paginationQuerySchema` | `findPaginatedAuctions` |
| `POST /api/v1/auction/:auctionId/bids` | `protect` | params `auctionIdParamSchema`; body `placeBidBodySchema` | `placeBid` |
| `PATCH /api/v1/auction/:auctionId` | `protect` | params `auctionIdParamSchema`; body `updateAuctionSchema` | `updateAuction` |
| `DELETE /api/v1/auction/:auctionId` | `protect` | params `auctionIdParamSchema` | `deleteAuction` |
| `PATCH /api/v1/auction/:auctionId/cancel` | `protect` | params `auctionIdParamSchema` | `cancelAuction` |
| `GET /api/v1/health` | None | None | `HealthController.getHealth` |
| `GET /api/v1/health/live` | None | None | `HealthController.getLiveness` |
| `GET /api/v1/health/ready` | None | None | `HealthController.getReadiness` |
| `GET /` | None | None | Inline root JSON response in `src/app.ts` |

`protect` accepts Bearer access token or `accessToken` cookie, verifies it, loads the user from `AuthRepository`, and rejects missing/banned users. `requireVerification`, `isAdmin`, and `isModerator` exist but are not mounted on these routes. Global rate limiter is 100 requests per 15 minutes and skips selected Render user agents and `/health` paths; because health is mounted under `/api/v1/health`, the exact skip check does not cover those mounted paths.

## 5. Testing & Build Setup

Vitest runs in Node with globals and aliases configured in `vitest.config.ts`. `npm test` runs all discovered tests; `npm run test:unit` excludes `**/*.integration.test.ts`; `npm run test:integration` loads `.env.test` via dotenv-cli and filters for `integration.test.ts`. `supertest` drives Express integration tests. Auction service tests use Vitest `vi.fn()` repository doubles; auction integration tests use the real `app` and Prisma database, deleting tables before each test and disconnecting Prisma after the suite. `src/modules/auth/auth.test.ts` makes in-process HTTP requests for not-found response and request-ID header behavior. No test execution or pass result is asserted by this document.

The existing auction tests show API drift: service tests call `createAuction` without its required `ownerId`, omit required `status`, and assert old data shapes/arguments; fixture dates are in the past relative to the repository date. The integration creation payload omits required `status`, so Zod rejects it; the integration test also uses real email/auth dependencies. Tests are not typechecked by `tsconfig.json` (`include` is `src/**/*`). Build uses `tsc && tsc-alias`; `tsconfig` has strict mode and `rootDir: src`.

## 6. Current Implementation Status & Known Gaps

### Implemented areas

- **Implemented, with tests present but not demonstrated as passing:** service-level auction creation/bid behavior and auction HTTP/database paths have test files; auth HTTP error/request-ID paths have a test file. Coverage is partial and the auction tests contain the drift noted above, so no feature can be verified as “100% complete and tested” from repository evidence.
- **Implemented flows:** email/password registration and login; hashed verification/reset tokens; access/refresh JWT issuance; database-backed refresh sessions with family IDs and rotation/replay-family revocation; logout, email verification, forgot/reset password; profile name update.
- **Implemented auction foundation:** create/update/read/list/my-list, owner soft-delete, cancellation, bid validation and transactional optimistic concurrency, anti-sniping extension, status-aware public list and owner-specific response mapping.
- **Implemented operational foundation:** request IDs, security headers, CORS, rate limiter, structured logging, health/readiness/liveness handlers, validated environment variables, DB connection check, and graceful shutdown.

### Missing functionality and architectural gaps

- No scheduler/worker transitions `SCHEDULED → ACTIVE → ENDED`, calculates reserve outcome (`UNSOLD`), selects winner, or advances payment/completion/dispute/refund statuses. State enums therefore describe planned lifecycle beyond current behavior.
- No auction/bid real-time transport (WebSocket/SSE), event publication, or durable outbox. Email events use in-process `EventEmitter`; delivery is best-effort after emission and can be lost on process exit.
- No payment, escrow, settlement, refund, dispute, or winner notification workflows despite schema states and winner/reserve fields.
- No dedicated browse/search filters for price, time, featured, sorting, or cursor pagination. Existing list is offset-based title/description substring search plus category/status; no “my bids”, bid history, or user listing endpoints exist.
- No admin/moderator auction management routes or moderation/suspension policy. Role middleware exists but is unused by mounted routes.
- Soft deletion is only filtered in `findById` and auction list methods; `update`, `updateStatus`, and `softDelete` do not include `deletedAt: null` guards. There is no DB constraint protecting concurrent updates outside the bid path.
- Session rows have expiry and revocation fields, but access-token middleware does not consult sessions; refresh expiry is checked in service. Session rotation updates the old row by unique JTI but does not condition the update on `isRevoked: false`, leaving concurrent refresh race handling limited.
- `src/modules/auth/repositories/auth.repository.ts` references `User.refreshToken`, but `User` in `prisma/schema.prisma` and the checked-in generated client have no such field. These calls (`updateRefreshToken` and `updatePasswordAndClearTokens`) are inconsistent with the current schema/generated Prisma types and are TypeScript build errors. Refresh sessions otherwise live in `Session`.
- `Auction.description` is required in Prisma, while `UpdateAuctionInput`/`updateAuctionSchema` permit `null`; a null update can reach Prisma and fail persistence. The domain entity describes it as nullable, so schema, domain, and request contracts disagree.
- Update validation is weaker than create validation and can persist terms that create rejects. Domain pagination throws plain errors, and request validation responses differ from both `ApiResponse` and the global error envelope.
- The response DTO exposes winner/highest-bidder IDs and participant summaries to public viewers; only reserve price is hidden. Confirm whether this identity visibility is intended before adding bidder privacy requirements.
- No complete automated coverage for domain transition matrix, privacy, validation edge cases, anti-sniping boundary math, concurrent bidding, refresh replay, or failure recovery. Integration tests require a configured `.env.test` and writable test database; none is provisioned by repository code.
