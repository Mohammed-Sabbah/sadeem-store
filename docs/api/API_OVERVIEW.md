# API Overview and Conventions

## Base and routing

API prefix is `/api`; all routes are mounted in [`backend/app.js`](../../backend/app.js). The frontend's [`next.config.ts`](../../frontend/next.config.ts) rewrites `/api/:path*` to `BACKEND_URL` or `NEXT_PUBLIC_API_URL` (required in production; falls back to `http://localhost:5000` in non-production).

## Request/response conventions

- JSON is the default body format. Product, variant and deposit image routes accept multipart uploads as listed in [API endpoints](API_ENDPOINTS.md). `/api/delivery` also accepts `application/x-sadeem-bin` binary payloads decoded by [`sadeemBinaryBody`](../../backend/middleware/sadeemBinary.js) and compresses eligible JSON responses with `gzip` via [`gzipJsonResponse`](../../backend/middleware/gzipResponse.js).
- Auth uses HttpOnly `accessToken`/`refreshToken` cookies; protected route authorization follows route middleware.
- Validation is route-specific. The validator file in each matrix row defines exact field constraints; handler/controller defines response fields.
- Restaurant Product variants do not require or return `stock`/`reservedStock`; restaurant cart and checkout availability is controlled by active Product/Variant/Store status and restaurant hours. General marketplace Product inventory remains stock-controlled.
- Successful API responses are direct JSON objects passed through `success`; there is no universal `{data: ...}` server envelope. User-facing `message`/`msg` text is Arabic. English service/controller errors are translated by [`errorMessages.js`](../../backend/utils/errorMessages.js); validation responses translate each validator message and include `errors` entries with `location`, `field`, and a field-specific Arabic `message` through [`validateRequest.js`](../../backend/schemas/validateRequest.js). Unmapped or internal errors remain generic Arabic rather than exposing implementation details.
- Unhandled server errors return a generic Arabic message without exposing internal details. Express/parser error statuses in the 400–599 range are preserved; invalid or missing statuses become 500.
- CORS allows origins configured through `FRONTEND_URL` and comma-separated `CORS_ALLOWED_ORIGINS`. Outside production, when both are unset, it allows `http://localhost:3000` and `http://127.0.0.1:3000`. Mutating requests are rejected for cross-site fetch metadata or an unapproved Origin/Referer.
- `authenticate` uses cookies, not Bearer token contents. Optional authentication's Bearer detection does not change this.
- `express-rate-limit` is mounted on `/api` via `apiLimiter` (`app.js`), on registration/login/refresh/password-change/OTP routes (`authRoutes.js`), on Jawwal Pay payment mutation routes (`paymentLimiter`) and payment status queries (`paymentQueryLimiter`), on order checkout/quote creation (`orderMutationLimiter`), and on deposit/withdrawal creation (`walletMutationLimiter`).
- `authenticate` (`backend/middleware/auth.js`) enforces `user.mustChangePassword` by returning `403` (`code: 'MUST_CHANGE_PASSWORD'`) for endpoints outside `/api/auth/me`, `/api/auth/change-password`, `/api/auth/logout`, and `/api/auth/refresh`.
- `GET /health` (`backend/app.js`) verifies `mongoose.connection.readyState === 1` and pings MongoDB, returning `503` if disconnected or unreachable.

## Route source of truth

Use the [route-derived endpoint matrix](API_ENDPOINTS.md) for active methods, paths, roles, middleware/validators and handlers. It was traced from `app.use` registration through route modules. A controller file or frontend API call alone does not establish that a route is active.

The retained [`backend/docs/API_DOCS.md`](../../backend/docs/API_DOCS.md) is a legacy draft with stale endpoint, idempotency and delivery-task claims. It should not be used as contract authority.
