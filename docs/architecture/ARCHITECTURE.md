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

The [`Next proxy`](../../frontend/proxy.ts) protects `/merchant/*` using a no-store `/api/auth/me` request through `coreApi`, forwarding cookies only to its configured backend. `/merchant/join` remains public. Only a validated backend `seller` with active, nondeleted user and approved/active/nondeleted store enters the workspace. Network, timeout, upstream and malformed-session failures return 503 rather than an account denial. The proxy never refreshes tokens.

The same proxy checks for an access or refresh cookie on `/admin`, `/driver`, `/checkout`, `/orders`, and `/account` paths without a backend lookup. If both cookies are absent, it redirects to login with the original path and query. Backend API middleware enforces authorization.

The merchant workspace uses a separate React Query client for the account and store returned by the browser's `/api/auth/me` check. Its [central keys](../../frontend/features/merchant/queries/merchant.keys.ts) scope the store profile to the account and store data to both identities. Private queries wait for their required identity, and changing the owner disposes the old client; public category queries use the root client. In-flight cache callbacks are guarded by the workspace lifetime. These boundaries isolate React Query data; they do not change or establish guarantees about request replay or session-expiration events in [`coreApi`](../../frontend/shared/lib/coreApi.ts). See [`MerchantShell`](../../frontend/features/merchant/components/MerchantShell.tsx) and [`AuthContext`](../../frontend/context/AuthContext.tsx).

For a 401 with a refresh cookie, the proxy sends the original merchant path/query to the existing login page in `recovery=merchant` mode. Login joins or starts the provider's deduplicated session check, which uses the single shared browser refresh transport. It consumes recovery mode from browser history, validates the response and safe merchant destination, then fully navigates back for a new server check. A reserved `__merchant_recovery` query marker prevents another automatic recovery if cookies remain inconsistent; successful server validation strips the marker. There is no cookie write/rotation on Next and no marker side effect from prefetching. Recovery responses are ignored after navigating away. Refresh denials and connection failures remain distinct in login feedback. Normal customer/admin login destinations retain their existing flow.

Verified pending sellers still receive no session; OTP verification keeps its existing `seller_pending` explanation. Session recovery displays generic access-denied feedback for 403 without classifying message text. Normal login retains its existing error mapping without navigating to the legacy `/merchant/pending-approval` demo. That page still uses local demo data/fake approval and is deferred: the proxy protects its URL and redirects eligible sellers to the real dashboard. It is not a live pending-account status endpoint. Sources: [`AuthContext`](../../frontend/context/AuthContext.tsx), [`useLogin`](../../frontend/features/auth/hooks/useLogin.ts), [`merchant session helpers`](../../frontend/features/auth/utils/merchantSession.ts), [`useVerifyPhone`](../../frontend/features/auth/hooks/useVerifyPhone.ts), [`legacy pending page`](../../frontend/app/merchant/pending-approval/page.tsx).

## Validation and uploads

Route-specific validators use `express-validator` and commonly finish through [`backend/schemas/validateRequest.js`](../../backend/schemas/validateRequest.js). Mongoose validation and unique indexes provide additional persistence constraints. Image routes use memory-backed Multer, then validate image bytes/metadata and upload via Cloudinary; route limits and field names are in the [API endpoint matrix](../api/API_ENDPOINTS.md).

## Transactions and errors

Checkout and several wallet/delivery workflows explicitly use `mongoose.startSession()` and `session.withTransaction()`. Callers must preserve the same session through all reads/writes. `config/db.withMongoTransaction` has a fallback that invokes its callback with `null` when it detects unsupported transactions; do not assume all callers retain atomicity in that fallback. See [financial rules](../business/FINANCIAL_RULES.md).

Controllers generally pass errors to Express. `errorHandler` maps Mongo duplicate keys to 409, Mongoose validation to 400, and otherwise uses `statusCode` or 500. Responses are not wrapped in one universal envelope: [`backend/utils/responses.js`](../../backend/utils/responses.js) sends the supplied object directly.

The merchant orders screen reads seller-scoped pages through [`orderService`](../../frontend/features/orders/services/order.service.ts) and the account/store-scoped [merchant query keys](../../frontend/features/merchant/queries/merchant.keys.ts). Its [list and detail drawer](../../frontend/features/merchant/components/MerchantOrders.tsx) keep the list mounted, retain its query in the URL, fetch details independently, and refresh server snapshots after the existing seller actions. List and non-terminal detail queries also poll every 15 seconds ([`useMerchantOrders`](../../frontend/features/merchant/queries/useMerchantOrders.ts), [`merchantOrderPolling`](../../frontend/features/merchant/queries/merchantOrderPolling.ts)): polling pauses while the tab is hidden (`refetchIntervalInBackground: false` plus a visibility check) and resumes with an immediate refetch on window focus; terminal (delivered/cancelled) details stop polling. The drawer keeps restaurant actions mounted during background refetches so their loading/confirmation state survives a poll cycle. Search matches order number or item title; the seller endpoint supports exact statuses and `status=open` for non-delivered, non-cancelled statuses before pagination. Seller order payloads omit the customer's phone (`deliveryPhone` and `userId.phoneNumber`); the detail drawer shows the recipient name and delivery address only. See [`order.route.js`](../../backend/routes/order.route.js) and [`order.service.js`](../../backend/services/order.service.js).

The merchant wallet screen ([`MerchantWallet`](../../frontend/features/merchant/components/MerchantWallet.tsx)) reads the embedded `{pending, available}` balance from `GET /api/stores/me/balance` and the transaction ledger from `GET /api/stores/me/transactions` (both strict, throw-on-malformed), polling every 15 seconds while the tab is visible. History amounts are ledger rows (net earnings, refunds, payouts, commission counterparts), not order subtotals; row detail opens a drawer with the related order and any gross/commission/net breakdown stored on the transaction. Store payouts remain admin-created (`POST /api/stores/:id/payouts`); the merchant screen has no payout-request action. Payout destination accounts shown on this screen are **UI-only**: they are stored in the browser (`localStorage`, scoped by store id) with no backend endpoint or model yet, so they are not sent to the server or shared with the admin. See [`storeRoutes.js`](../../backend/routes/storeRoutes.js) and [`transaction.service.js`](../../backend/services/transaction.service.js).

The [order detail](../../frontend/features/merchant/components/MerchantOrderDetail.tsx) labels subtotal before commission and displays validated financial snapshot values only for non-cancelled orders; an unprocessed snapshot is marked pending. [Wallet presentation](../../frontend/features/merchant/components/merchantWalletDisplay.ts) renders cancelled movements neutrally and completed platform commission as informational. [Payout account editing](../../frontend/features/merchant/components/MerchantPayoutAccountManager.tsx) reports browser storage failures and keeps the form open for retry.

The merchant home dashboard reads `GET /api/stores/me/dashboard` with a preset sales period (`today`, `last7Days` by default, `last30Days`, or `thisMonth`) and `groupBy=day`. Period sales, completed orders, average order value, growth, the chart, and top-selling products are scoped to delivered orders by `deliveredAt` and use delivered order subtotals. Order-status counters in the same payload span all periods. The overview polls every 30 seconds while visible. React Query scopes overview entries by account, store, and period. Related product, store, and order updates invalidate all periods for that store. The period selector remains interactive while the selected overview loads or reports an error. See [`MerchantHomeView`](../../frontend/features/merchant/components/MerchantHomeView.tsx), [`merchant.keys`](../../frontend/features/merchant/queries/merchant.keys.ts), and [`sellerDashboard.service.js`](../../backend/services/sellerDashboard.service.js).

The collecting queue and the sidebar pending-orders query poll every 15 seconds while visible. The sidebar requests the newest 50 pending orders. It shows the server's pending total until the merchant opens Orders from the sidebar, then counts matching orders from the returned page created after that visit. The mobile notification bell polls unread counts like the desktop bell. See [`MerchantSidebar`](../../frontend/features/merchant/components/MerchantSidebar.tsx), [`merchantOrderPolling`](../../frontend/features/merchant/queries/merchantOrderPolling.ts), and [`MerchantMobileHeader`](../../frontend/features/merchant/components/MerchantMobileHeader.tsx).

The merchant store-details screen (`/merchant/store-details`, linked from the sidebar) edits the existing store profile through `PATCH /api/stores/me`: store info (`name`, `description`) and address (`region`, `city`, `detailedAddress`, `coordinates`) save per section via [`useUpdateStoreProfileMutation`](../../frontend/features/merchant/queries/useMerchantQueries.ts), which updates the profile cache on success. The address form preserves the existing `isDefault` flag and requires a point within the existing coarse Gaza bounds, an active region, and a city belonging to it. The region catalog comes from [`useRegionCatalog`](../../frontend/features/regions/hooks/useRegionCatalog.ts); loading, failure, or an empty active catalog blocks validation and failure offers retry, including when cached data exists. In the shared [`StoreMapPicker`](../../frontend/features/store/components/StoreMapPicker.tsx), the store-edit mode keeps a chosen physical point and treats the nearest city center as a suggestion: it adopts the suggested region/city only if both are valid in the active catalog, allows manual correction, and does not reject a point solely because its nearest region is inactive. Opening the map does not write a point. Registration retains the shared picker's default behavior. Backend address validation checks the active region and city against the regions collection. Owner name/phone are read-only from the authenticated session (the PATCH endpoint rejects identity fields), and restaurant hours reuse the existing sidebar hours modal. The store logo uploads through `POST /api/stores/me/logo` (shared multer + Cloudinary middleware, returns the hosted URL only); the store-details form then persists it through the same `PATCH /me` write (`logo: ''` removes it), so there is still a single logo write path. The client enforces PNG/JPEG/WebP up to 1 MB (demo spec) while the backend keeps its global 10 MB image limit.
