# Auction Backend

An Express API for account authentication, user profiles, and timed auctions. The service uses PostgreSQL through Prisma and provides email verification and password reset flows, cookie or bearer token authentication, auction creation and bidding, and database health endpoints.

## Core features

- **Authentication:** registration, email verification, login, refresh-token rotation, logout, forgot-password, and password reset. Passwords are hashed with bcryptjs. Access and refresh JWTs are set in HTTP-only cookies on login, verification, and refresh. Protected routes also accept a bearer access token.
- **User management:** fetch the authenticated user and update the account name. User records have `USER`, `ADMIN`, or `MODERATOR` roles and verified/banned flags. The current mounted routes do not expose administrative user management.
- **Auctions:** create an auction, retrieve an auction by ID, and place a bid. Bid rules require an active auction within its time window, reject owner bidding, and enforce the starting/current bid plus the bid step. Bid updates use optimistic version checks and are stored with the auction update in a transaction. Optional anti-sniping extension fields are supported.
- **Email:** Resend sends verification, password reset, and password-change notification emails through in-process auth events with retry handling.
- **Operations:** health, liveness, and readiness endpoints; request IDs; security middleware; request logging; and graceful shutdown.

There is no auction list/search endpoint, payment flow, admin route, or API documentation generator in the current routes.

## Tech stack

- Node.js with TypeScript, ECMAScript modules, and Express 5
- PostgreSQL, Prisma 7, `@prisma/adapter-pg`, and `pg`
- Zod request and environment validation
- `jsonwebtoken` for JWTs and `bcryptjs` for password hashing
- Resend for email delivery
- Pino logging, Helmet, CORS, Express rate limiting, and cookie-parser
- `tsx` for development; TypeScript and `tsc-alias` for builds
- Vitest and Supertest in the test toolchain

## Project structure

```text
src/
  app.ts                     Express middleware and route mounting
  server.ts                  Database startup, HTTP listener, shutdown hooks
  common/                    Middleware, shared types, response/error helpers
  config/                    Environment validation, Resend client, shutdown
  infrastructure/            Prisma, email, events, repositories, security
  lib/                       Logger
  modules/
    auth/                     Authentication routes, service, DTOs, repositories
    users/                    User profile route, service, repository
    auction/                  Auction routes, domain rules, service, repository
    health/                   Health, liveness, readiness endpoints
prisma/
  schema.prisma               Database models and enums
  migrations/                 SQL migration history
```

## Prerequisites and local setup

- Node.js with support for the project’s ES2023 target and npm
- PostgreSQL database
- A Resend API key and a sender address configured for Resend

Install dependencies and prepare the environment:

```bash
npm install
cp .env.example .env
```

Edit `.env` to add every required variable listed below. The checked-in `.env.example` does not currently contain all required variables, so copying it alone is not sufficient. Ensure the target PostgreSQL database already exists, then generate the Prisma client, apply the migrations, and start the server:

```bash
npx prisma generate
npx prisma migrate dev
npm run dev
```

The default port is `5000`; the API base URL is `http://localhost:5000/api/v1`. The root URL `http://localhost:5000/` is also available as a simple service response. The server connects to PostgreSQL before listening.

## Environment variables

`src/config/env.ts` validates these settings when the app starts. Values below are examples/placeholders, not credentials.

| Variable              | Required | Default       | Purpose / validation                                                                        |
| --------------------- | -------- | ------------- | ------------------------------------------------------------------------------------------- |
| `PORT`                | No       | `5000`        | HTTP listening port; coerced to a number.                                                   |
| `NODE_ENV`            | No       | `development` | One of `development`, `production`, or `test`. Production enables the `secure` cookie flag. |
| `LOG_LEVEL`           | No       | `info`        | One of `fatal`, `error`, `warn`, `info`, or `debug`.                                        |
| `DATABASE_URL`        | Yes      | —             | Valid PostgreSQL connection URL, used by Prisma’s PostgreSQL adapter and the Prisma CLI.    |
| `JWT_ACCESS_SECRET`   | Yes      | —             | At least 8 characters; use a strong unique secret.                                          |
| `JWT_ACCESS_EXPIRES`  | No       | `15m`         | Access-token expiry string.                                                                 |
| `JWT_REFRESH_SECRET`  | Yes      | —             | At least 8 characters; use a different strong secret from the access secret.                |
| `JWT_REFRESH_EXPIRES` | No       | `7d`          | Refresh-token expiry string.                                                                |
| `COOKIE_EXPIRES_DAYS` | No       | `7`           | Number of days for the refresh cookie; must be at least 1.                                  |
| `EMAIL_FROM`          | Yes      | —             | Sender value passed to Resend.                                                              |
| `RESEND_API_KEY`      | Yes      | —             | Non-empty Resend API key.                                                                   |
| `FRONTEND_URL`        | Yes      | —             | Valid base URL used to build verification, reset, and support links.                        |
| `ALLOWED_ORIGINS`     | Yes      | —             | Comma-separated allowed browser origins; each is used as a CORS origin.                     |

Safe local template for `.env`:

```dotenv
PORT=5000
NODE_ENV=development
LOG_LEVEL=info
DATABASE_URL="postgresql://USER:PASSWORD@HOST:5432/DATABASE"
JWT_ACCESS_SECRET="replace-with-a-long-random-secret"
JWT_ACCESS_EXPIRES=15m
JWT_REFRESH_SECRET="replace-with-a-different-long-random-secret"
JWT_REFRESH_EXPIRES=7d
COOKIE_EXPIRES_DAYS=7
EMAIL_FROM="Auction App <no-reply@example.test>"
RESEND_API_KEY="replace-with-your-resend-api-key"
FRONTEND_URL="http://localhost:3000"
ALLOWED_ORIGINS="http://localhost:3000"
```

The checked-in `.env.example` has older `EMAIL_USER` and `EMAIL_PASS` placeholders, which are not read by the application. It omits `RESEND_API_KEY` and `ALLOWED_ORIGINS`, which are required by current startup validation. Do not copy real values from `.env` or `.env.test` into documentation or source control.

## Database and Prisma schema

The Prisma schema uses PostgreSQL and generates the client into `src/generated/prisma` (generated output is not listed as a tracked source file). The Prisma CLI reads `DATABASE_URL` from the project environment via `prisma.config.ts`.

Models:

- **`User`** — unique email, password hash, optional name, role, verification/ban flags, password reset and email verification token state, and relations to sessions, bids, owned auctions, won auctions, and auctions led by the user.
- **`Session`** — user relation, hashed refresh token, token family and `jti`, optional user-agent/IP metadata, revocation state, expiry, and creation time.
- **`Auction`** — title, description, category, image URLs, status, prices, bid count/current leader, start/end times, anti-sniping extension values, owner/winner, optimistic-lock version, timestamps, and soft-delete timestamp.
- **`Bid`** — auction, bidder, amount, and creation time. Auction and bidder indexes support bid lookups.

Enums are `Role` (`USER`, `ADMIN`, `MODERATOR`), `AuctionCategory` (`ELECTRONICS`, `ART`, `VEHICLES`, `COLLECTIBLES`, `OTHER`), and `AuctionStatus` (`DRAFT`, `SCHEDULED`, `ACTIVE`, `ENDED`, `SUSPENDED`, `UNSOLD`, `PENDING_PAYMENT`, `COMPLETED`, `CANCELLED`, `DISPUTED`, `REFUNDED`). Auction indexes cover status/end time, category/status, owner, and featured/status.

Useful Prisma commands:

```bash
npx prisma generate       # Generate the client after install or schema changes
npx prisma migrate dev    # Create/apply development migrations
npx prisma migrate deploy # Apply checked-in migrations in a deployment
```

The migration files in `prisma/migrations` are the database history. Keep them in sync with changes to `prisma/schema.prisma` by creating migrations during development.

## npm scripts

| Command                    | Behavior                                                                                                                                                                        |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run dev`              | Run `tsx watch src/server.ts`.                                                                                                                                                  |
| `npm run build`            | Compile TypeScript and rewrite aliases with `tsc-alias`.                                                                                                                        |
| `npm start`                | Run the compiled `dist/server.js`; build first.                                                                                                                                 |
| `npm test`                 | Run all tests with `vitest run`.                                                                                                                                                |
| `npm run test:unit`        | Run Vitest excluding files named `*.integration.test.ts`.                                                                                                                       |
| `npm run test:integration` | Run `dotenv -e .env.test -- vitest run integration.test.ts`. The script’s filename filter should be checked against the nested integration test locations before relying on it. |

Other package scripts are `clean`, `lint`, `format:check`, and `format:fix`.

## API reference

Base URL: `http://localhost:5000/api/v1`. All request bodies below use JSON. Unless stated otherwise, successful API responses use this envelope:

```json
{ "success": true, "message": "...", "data": {} }
```

Errors from the global handler have `success: false`, `status`, `message`, and `requestId`; development responses also include `stack`. Validation errors are returned directly as HTTP 400 with `{ "status": "fail", "message": "..." }`.

Protected endpoints accept `Authorization: Bearer <access-token>` or the `accessToken` HTTP-only cookie. Auth cookies are set by login, email verification, and refresh; they use `SameSite=None`, and `Secure` in production. Cookie-based clients must send credentials.

### Health and service

| Method and path            | Auth | Request | Success                                                                                                           |
| -------------------------- | ---- | ------- | ----------------------------------------------------------------------------------------------------------------- |
| `GET /`                    | No   | None    | `200`; `{success:true,message,timestamp}`.                                                                        |
| `GET /health`              | No   | None    | **Not mounted.**                                                                                                  |
| `GET /api/v1/health`       | No   | None    | `200` when DB is up, otherwise `503`; includes status, uptime, timestamp, database check, and system memory/load. |
| `GET /api/v1/health/live`  | No   | None    | `200`; `{ "status": "ok" }`.                                                                                      |
| `GET /api/v1/health/ready` | No   | None    | `200` with `{status:"ready",database:"up"}` or `503` with `not_ready` / `down`.                                   |

### Authentication (`/api/v1/auth`)

Passwords must be 6–50 characters and contain at least one uppercase letter and one number. Email fields must be valid email addresses. Verification and reset query tokens must be 64 hexadecimal characters.

| Method and path                  | Auth           | Request                                                                                                 | Success                                                                                                             |
| -------------------------------- | -------------- | ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `POST /register`                 | No             | `{ "name": "Jane Doe", "email": "jane@example.com", "password": "Password1" }` (`name` minimum 2 chars) | `201`; `{data:{user:{id,email,name,role,isBanned,isVerified}}}`. Emits a verification email event; does not log in. |
| `POST /login`                    | No             | `{ "email": "jane@example.com", "password": "Password1" }`                                              | `200`; same public user shape; sets `accessToken` and `refreshToken` cookies.                                       |
| `GET /refresh`                   | Refresh cookie | Send `refreshToken` cookie                                                                              | `200`; sets rotated access and refresh cookies. Old session is revoked as part of rotation.                         |
| `GET /verify-email?token=...`    | No             | 64-character hex query token                                                                            | `200`; `{data:{user:{id,email,name,role,isBanned,isVerified}}}` and sets auth cookies.                              |
| `POST /resend-verification`      | No             | `{ "email": "jane@example.com" }`                                                                       | `200`; sends/queues a new verification email event.                                                                 |
| `POST /forgot-password`          | No             | `{ "email": "jane@example.com" }`                                                                       | `200`; emits a reset email for a known account; response is also successful for an unknown email.                   |
| `POST /reset-password?token=...` | No             | `{ "newPassword": "NewPassword1" }` and 64-character hex query token                                    | `200`; resets password, revokes all user sessions, and emits a password-change notice.                              |
| `GET /me`                        | Access token   | None                                                                                                    | `200`; `{data:{user:{id,email,name,role,isBanned,isVerified}}}`.                                                    |
| `POST /logout`                   | Access token   | Refresh cookie is used to revoke the current session when present                                       | `200`; clears both auth cookies.                                                                                    |

The email links target the frontend as `${FRONTEND_URL}/verify-email/<token>` and `${FRONTEND_URL}/reset-password/<token>`. The frontend must pass the token to the corresponding backend query parameter endpoint.

### Users (`/api/v1/user`)

| Method and path  | Auth         | Request                                               | Success                                                          |
| ---------------- | ------------ | ----------------------------------------------------- | ---------------------------------------------------------------- |
| `PATCH /profile` | Access token | `{ "name": "Jane Updated" }` (`name` minimum 2 chars) | `200`; `{data:{user:{id,email,name,role,isBanned,isVerified}}}`. |

### Auctions (`/api/v1/auction`)

Auction categories: `ELECTRONICS`, `ART`, `VEHICLES`, `COLLECTIBLES`, `OTHER`. Auction responses include `id`, `title`, `description`, `category`, `images`, `isFeatured`, `status`, `startingPrice`, `bidStep`, `currentBid`, `bidCount`, `hasReserve`, `startTime`, `endTime`, extension settings, owner/winner/highest-bidder IDs and participant summaries, and `createdAt`. The reserve amount itself is not returned.

| Method and path         | Auth         | Request                                                                                                                                                                                                                                                                                                                                                   | Success                                                                                                                                                                                                                                                                                                                  |
| ----------------------- | ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `POST /`                | Access token | `{ "title":"Vintage camera", "description":"A working film camera", "category":"COLLECTIBLES", "images":["https://example.com/camera.jpg"], "ownerId":"USER_ID", "startingPrice":1000, "bidStep":100, "reservePrice":1500, "startTime":"2030-01-01T10:00:00.000Z", "endTime":"2030-01-02T10:00:00.000Z", "extensionWindowSecs":60, "extensionSecs":120 }` | `201`; `{data:{auction:<auction response>}}`. `title` is 3–100 chars, description 10–2000, at least one image URL, positive prices, end after start, and reserve (if set) at least starting price. `ownerId` is currently required by body validation; the controller then overwrites it with the authenticated user ID. |
| `GET /:auctionId`       | No           | Auction ID path parameter                                                                                                                                                                                                                                                                                                                                 | `200`; `{data:{auction:<auction response>}}`.                                                                                                                                                                                                                                                                            |
| `POST /:auctionId/bids` | Access token | `{ "amount": 1200 }` (positive number)                                                                                                                                                                                                                                                                                                                    | `200`; `{data:{auction:<updated auction response>}}`. Bid must meet the current minimum and auction must be active/open; owner bids are rejected.                                                                                                                                                                        |

An auction’s first minimum bid is its starting price; later minimum bids are `currentBid + bidStep`. A bid inside the configured extension window pushes the end time by `extensionSecs`. Auction creation does not accept a status; the schema default is `DRAFT`, while bidding requires `ACTIVE`.

### Other route behavior

- Unknown routes return a 404 through the global error handler.
- The global rate limiter allows 100 requests per IP per 15-minute window (with health/monitoring skips); excess requests return 429.
- CORS permits the comma-separated origins in `ALLOWED_ORIGINS` and credentials.
