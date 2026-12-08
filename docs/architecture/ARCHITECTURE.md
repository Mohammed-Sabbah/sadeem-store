# Architecture and Request Lifecycle

## Style and boundaries

The backend is a single Express application organized into route modules, controllers, domain services, Mongoose models, request validators, middleware, and utilities. It is not a separately deployed service-per-domain architecture. Routes express HTTP/auth boundaries; controllers translate requests/results; services implement multi-model workflows; models define persistence shape and indexes.

The frontend is a Next.js App Router client with page/layout components and feature folders containing API services, hooks, queries, types, and UI. Feature services share one fetch wrapper; the Next.js rewrite sends `/api/*` to the backend.

## Request path

```mermaid
sequenceDiagram
  participant B as Browser
  participant N as Next.js
  participant E as Express
  participant R as Route + middleware
  participant C as Controller
  participant S as Domain service
  participant M as Mongoose/MongoDB
  B->>N: feature service request (/api/...)
  N->>E: rewrite to BACKEND_URL
  E->>E: CORS, body parsers, cookies, mutating-origin check
  E->>R: mounted /api route
  R->>R: auth, role/store eligibility, validation, upload
  R->>C: handler
  C->>S: domain operation
  S->>M: query/update, often in session transaction
  M-->>S: result
  S-->>C: domain result
  C-->>B: route-specific JSON/status
```

Mount points and global middleware are in [`backend/app.js`](../../backend/app.js); server/database startup is in [`backend/index.js`](../../backend/index.js). No global API limiter is mounted there, despite an exported limiter in [`backend/middleware/rateLimiter.js`](../../backend/middleware/rateLimiter.js).

## Authentication and authorization

- `authenticate` reads the `accessToken` HttpOnly cookie, verifies an HS256 access token, reloads the User, checks active/not-deleted state and confirms its refresh-token family remains active.
- Seller authentication additionally loads the seller's Store and requires not-deleted, approved and active status. It sets `req.store`.
- `authorize(...roles)` checks the persisted role. Seller-only product routes also use `verifyActiveStore`.
- `optionalAuthenticate` checks cookie or Bearer presence but calls `authenticate`, which reads only the cookie. Treat Bearer support as NOT IMPLEMENTED.
- Access and refresh cookie lifetimes are 15 minutes and 15 days respectively; both are HttpOnly and SameSite=Lax. See [`backend/config/cookies.js`](../../backend/config/cookies.js) and [`backend/utils/token.js`](../../backend/utils/token.js).
- The frontend sends credentials and retries one non-auth 401 after a shared refresh request; see [`frontend/shared/lib/coreApi.ts`](../../frontend/shared/lib/coreApi.ts).

## Validation and uploads

Route-specific validators use `express-validator` and commonly finish through [`backend/schemas/validateRequest.js`](../../backend/schemas/validateRequest.js). Mongoose validation and unique indexes provide additional persistence constraints. Image routes use memory-backed Multer, then validate image bytes/metadata and upload via Cloudinary; route limits and field names are in the [API endpoint matrix](../api/API_ENDPOINTS.md).

## Transactions and errors

Checkout and several wallet/delivery workflows explicitly use `mongoose.startSession()` and `session.withTransaction()`. Callers must preserve the same session through all reads/writes. `config/db.withMongoTransaction` has a fallback that invokes its callback with `null` when it detects unsupported transactions; do not assume all callers retain atomicity in that fallback. See [financial rules](../business/FINANCIAL_RULES.md).

Controllers generally pass errors to Express. `errorHandler` maps Mongo duplicate keys to 409, Mongoose validation to 400, and otherwise uses `statusCode` or 500. Responses are not wrapped in one universal envelope: [`backend/utils/responses.js`](../../backend/utils/responses.js) sends the supplied object directly.
