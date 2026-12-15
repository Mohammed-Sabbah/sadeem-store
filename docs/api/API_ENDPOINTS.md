# Active API Endpoint Matrix

Derived from route modules mounted in [`backend/app.js`](../../backend/app.js). “Public” means no `authenticate` middleware is in the route chain; request validators/handlers may still reject inputs. A validator reference points to the exact params/query/body rules; inspect the controller for response payload shape. All paths include `/api`.

## Authentication

| Method | Path | Access | Handler | Validation / notes |
|---|---|---|---|---|
| GET | `/api/auth/me` | Authenticated | `getMe` | `authenticate` |
| POST | `/api/auth/register` | Public | `register` | `registerLimiter`, `validateRegisterUser`; phone-only registration, sets `isPhoneVerified: false` & OTP cookie, or `409` `requiresVerification` + fresh SMS OTP if phone belongs to an unverified account |
| POST | `/api/auth/register/seller` | Public | `registerSeller` | `registerLimiter`, seller + store validators; phone-only registration, sets `isPhoneVerified: false` & OTP cookie, or `409` `requiresVerification` + fresh SMS OTP if phone belongs to an unverified account |
| POST | `/api/auth/verify-phone` | Public | `verifyPhone` | OTP validator, OTP limiter |
| POST | `/api/auth/resend-verification` | Public | `resendVerification` | `validateResendVerification` (Palestinian `phoneNumber`), OTP limiter; SMS-only |
| POST | `/api/auth/login` | Public | `login` | auth + login-account limiters, login validator; unverified `inActive` accounts receive `403` `requiresVerification` + fresh SMS OTP |
| POST | `/api/auth/logout` | Public | `logout` | No route validator |
| POST | `/api/auth/refresh` | Refresh cookie | `refresh` | auth limiter, refresh validator |
| POST | `/api/auth/change-password` | Authenticated | `changePassword` | auth limiter, auth, validator |
| POST | `/api/auth/forgot-password` | Public | `forgotPassword` | OTP limiter, `validateForgotPassword` (Palestinian `phoneNumber`); sends OTP via SMS |
| POST | `/api/auth/verify-otp` | Public | `verifyOtp` | OTP limiter, validator |
| POST | `/api/auth/reset-password` | Public | `resetPassword` | OTP limiter, validator |

Source: [`routes/authRoutes.js`](../../backend/routes/authRoutes.js), [`controllers/authController.js`](../../backend/controllers/authController.js), [`schemas/userSchema.js`](../../backend/schemas/userSchema.js).

## Users

| Method | Path | Access | Handler | Validation |
|---|---|---|---|---|
| GET | `/api/users/me` | Authenticated | `getMe` | — |
| PATCH | `/api/users/profile` | Authenticated | `updateProfile` | `validateUpdateProfile` |
| GET | `/api/users/` | Admin | `listUsers` | `validateListUsers`; returns `statusCounts`, `pagination`, and role-enriched stats (customer wallet/orders, driver earnings/payouts/tasks, seller store) |
| POST | `/api/users/driver` | Admin | `createDriver` | `validateCreateDriver` |
| GET | `/api/users/:id` | Admin | `listUser` | `validateUserId` |
| PATCH | `/api/users/user/:id/status` | Admin | `changeUserStatus` | `validateChangeUserStatus` |
| PATCH | `/api/users/driver/:id/status` | Admin | `changeDriverStatus` | `validateChangeUserStatus` |

Source: [`routes/user.route.js`](../../backend/routes/user.route.js), [`controllers/user.controller.js`](../../backend/controllers/user.controller.js), [`schemas/userSchema.js`](../../backend/schemas/userSchema.js).

## Catalog, categories and variants

| Method | Path | Access | Handler | Validation / middleware |
|---|---|---|---|---|
| GET | `/api/categories/` | Public | `getAllCategories` | — |
| GET | `/api/categories/:slug` | Public | `getCategoryBySlug` | `validateCategorySlug` |
| POST | `/api/categories/` | Admin | `createCategory` | `validateCategory()` |
| PATCH | `/api/categories/:id` | Admin | `updateCategory` | ID + `validateCategory(true)` |
| DELETE | `/api/categories/:id/variant-attributes/:attributeKey` | Admin | `deleteCategoryVariantAttribute` | `validateCategoryVariantAttribute` |
| DELETE | `/api/categories/:id` | Admin | `deleteCategory` | `validateCategoryId` |
| GET | `/api/products/` | Public | `getPublicProducts` | `validatePublicProductQuery` |
| GET | `/api/products/seller` | Approved active seller | `getSellerProducts` | auth, seller role/store, `validateSellerProductQuery` |
| GET | `/api/products/admin` | Admin | `getAdminProducts` | auth, admin |
| GET | `/api/products/admin/:id` | Admin | `getAdminProductById` | ID validator |
| POST | `/api/products/` | Approved active seller | `createProduct` | multipart `images` (max 5), create schema, Cloudinary |
| GET | `/api/products/:id` | Public | `getPublicProduct` | `validateProductId` |
| PATCH | `/api/products/:id` | Approved active seller | `updateProduct` | multipart `images` (max 5), update schema, Cloudinary |
| PATCH | `/api/products/:id/approval` | Admin | `updateProductApproval` | ID + approval schema |
| DELETE | `/api/products/:id` | Approved active seller | `deleteProduct` | ID validator |
| POST | `/api/products/:id/variants` | Approved active seller | `createVariants` | multipart `image` (max 8), parse payload, schema, Cloudinary |
| PATCH | `/api/products/:id/variants` | Approved active seller | `updateVariants` | multipart `image` (max 8), parse payload, patch schema, Cloudinary |
| PATCH | `/api/products/:id/variants/approval` | Admin | `updateVariantsApproval` | ID + approval schema |
| DELETE | `/api/products/:id/variants` | Approved active seller | `deleteVariants` | ID + batch IDs |

Sources: [`productRoutes.js`](../../backend/routes/productRoutes.js), [`productController.js`](../../backend/controllers/productController.js), [`variantRoutes.js`](../../backend/routes/variantRoutes.js), [`variantController.js`](../../backend/controllers/variantController.js), [`categoryRoutes.js`](../../backend/routes/categoryRoutes.js), [`categoryController.js`](../../backend/controllers/categoryController.js), schemas in [`backend/schemas/`](../../backend/schemas/).

## Stores

| Method | Path | Access | Handler | Validation |
|---|---|---|---|---|
| GET | `/api/stores/` | Public | `getPublicStores` | — |
| GET | `/api/stores/me` | Seller role | `getMyStore` | auth; seller eligibility enforced by auth middleware |
| GET | `/api/stores/admin` | Admin | `getAdminStores` | admin-store query schema |
| GET | `/api/stores/:id` | Public | `getPublicStore` | Store ID |
| PATCH | `/api/stores/me` | Seller role | `updateMyStore` | update schema |
| GET | `/api/stores/me/balance` | Seller role | `getMyStoreBalance` | — |
| GET | `/api/stores/me/transactions` | Seller role | `getMyStoreTransactions` | store transaction-history schema |
| GET | `/api/stores/me/dashboard` | Seller role | `getMyStoreDashboard` | analytics query |
| GET | `/api/stores/me/analytics/sales` | Seller role | `getMyStoreSalesAnalytics` | analytics query |
| GET | `/api/stores/me/analytics/orders` | Seller role | `getMyStoreOrdersAnalytics` | analytics query |
| GET | `/api/stores/:id/balance` | Admin | `getStoreBalance` | Store ID |
| POST | `/api/stores/:id/payouts` | Admin | `createStorePayout` | Idempotency-Key + payout schema |
| PATCH | `/api/stores/:id/approve` | Admin | `approveStore` | Store ID |
| PATCH | `/api/stores/:id/reject` | Admin | `rejectStore` | Store ID |
| PATCH | `/api/stores/me/toggle-status` | Approved active seller | `toggleStoreStatus` | Toggles the owner's temporary pause state |

Source: [`routes/storeRoutes.js`](../../backend/routes/storeRoutes.js), [`controllers/storeController.js`](../../backend/controllers/storeController.js), [`controllers/transaction.controller.js`](../../backend/controllers/transaction.controller.js), schemas in [`backend/schemas/`](../../backend/schemas/).

## Regions and hubs

| Method | Path | Access | Handler | Validation |
|---|---|---|---|---|
| POST | `/api/regions/` | Admin | `createRegion` | create-region schema |
| POST | `/api/regions/:id/cities` | Admin | `addCity` | create-city schema |
| GET | `/api/regions/` | Public or optional cookie auth | `getAllRegions` | region-scope schema |
| GET | `/api/regions/:id` | Public or optional cookie auth | `getRegionById` | Region ID |
| PATCH | `/api/regions/:id/status` | Admin | `updateRegionStatus` | ID + status schema |
| PATCH | `/api/regions/:id/center` | Admin | `updateRegionCenter` | center schema |
| PATCH | `/api/regions/:id/cities/:cityId/center` | Admin | `updateCityCenter` | city-center schema |
| POST | `/api/hubs/` | Admin | `createHub` | create-hub schema |
| GET | `/api/hubs/` | Admin | `getHubs` | hub filter schema |
| GET | `/api/hubs/:hubId` | Admin | `getHubById` | Hub ID |
| PATCH | `/api/hubs/:hubId` | Admin | `updateHub` | ID, load existing Hub, update schema |
| PATCH | `/api/hubs/:hubId/status` | Admin | `toggleHubStatus` | Hub ID |

Sources: [`regionRoutes.js`](../../backend/routes/regionRoutes.js), [`controllers/regionController.js`](../../backend/controllers/regionController.js), [`hub.routes.js`](../../backend/routes/hub.routes.js), [`controllers/hub.controller.js`](../../backend/controllers/hub.controller.js).

## Cart, wallet and transactions

| Method | Path | Access | Handler | Validation / notes |
|---|---|---|---|---|
| GET | `/api/cart/` | User | `getCart` | Auth + user role |
| PATCH | `/api/cart/` | User | `changeCart` | `validateCartChange` |
| POST | `/api/cart/import` | User | `importCart` | `validateCartImport` |
| GET | `/api/wishlist/` | User | `getWishlist` | Auth + user role |
| PATCH | `/api/wishlist/` | User | `changeWishlist` | `validateWishlistChange` |
| POST | `/api/wishlist/import` | User | `importWishlist` | `validateWishlistImport` |
| GET | `/api/wallet/` | User | `getWallet` | Auth + user role |
| GET | `/api/transactions/user` | User | `getTransactions` | history query |
| PATCH | `/api/transactions/:id/cancel` | User | `cancelTransaction` | Transaction ID |
| GET | `/api/transactions/admin` | Admin | `listTransactions` | transaction filters (`status`, `type`, `search`, `createdFrom`, `createdTo`, `offset`, `limit`); populates `userId`/`storeId`/`verifiedBy` and returns `summary` |
| GET | `/api/transactions/:id` | Authenticated owner or admin | `getTransaction` | Transaction ID; handler scopes non-admin to owner |
| POST | `/api/deposits/` | User | `createDepositRequest` | multipart `proofImage`, deposit schema, Cloudinary |
| PATCH | `/api/deposits/:id/approve` | Admin | `approveDepositRequest` | deposit approval schema |
| PATCH | `/api/deposits/:id/reject` | Admin | `rejectDepositRequest` | deposit action schema |
| POST | `/api/withdrawals/` | User | `createWithdrawalRequest` | withdrawal schema |
| PATCH | `/api/withdrawals/:id/approve` | Admin | `approveWithdrawalRequest` | withdrawal action schema |
| PATCH | `/api/withdrawals/:id/reject` | Admin | `rejectWithdrawalRequest` | withdrawal action schema |

Sources: [`cart.route.js`](../../backend/routes/cart.route.js), [`controllers/cart.controller.js`](../../backend/controllers/cart.controller.js), [`wishlist.route.js`](../../backend/routes/wishlist.route.js), [`controllers/wishlist.controller.js`](../../backend/controllers/wishlist.controller.js), [`walletRoutes.js`](../../backend/routes/walletRoutes.js), [`controllers/walletController.js`](../../backend/controllers/walletController.js), [`transactions.route.js`](../../backend/routes/transactions.route.js), [`controllers/transaction.controller.js`](../../backend/controllers/transaction.controller.js), [`deposit.route.js`](../../backend/routes/deposit.route.js), [`controllers/deposit.controller.js`](../../backend/controllers/deposit.controller.js), [`withdrawal.route.js`](../../backend/routes/withdrawal.route.js), [`controllers/withdrawal.controller.js`](../../backend/controllers/withdrawal.controller.js).

## Orders, delivery and admin settings

| Method | Path | Access | Handler | Validation / notes |
|---|---|---|---|---|
| GET | `/api/orders/` | User | `getOrders` | order list query; attaches `orderGroup` summary (`subtotal`, `deliveryFee`, `totalAmount`, statuses) |
| GET | `/api/orders/store` | Seller | `getStoreOrders` | order list query; attaches `orderGroup` summary |
| GET | `/api/orders/admin` | Admin | `getOrders` | order list query; attaches `orderGroup` summary, resolved `deliveryRegionName`/`deliveryCityName`, `statusCounts`, and financial `summary` |
| POST | `/api/orders/calculate-total` | User | `calculateOrderTotal` | total-calculation schema |
| GET | `/api/orders/:id` | User, seller or admin | `getOrderById` | Order ID; populates `storeId` / `userId` and attaches `orderGroup` summary |
| POST | `/api/orders/` | User | `placeOrder` | `Idempotency-Key` + checkout schema |
| POST | `/api/orders/jawwal-pay/payments/:paymentId/confirm` | User | `confirmPayment` | Payment ownership + OTP schema + payment rate limiter; validates provider paid details before the shared settlement path |
| GET | `/api/orders/jawwal-pay/payments/:paymentId` | User | `getPayment` | Payment ownership + payment rate limiter; queries provider status and reconciles only verified paid/terminal states |
| POST | `/api/orders/jawwal-pay/payments/:paymentId/cancel` | User | `cancelPayment` | Payment ownership; provider cancellation is allowed only for pending/OTP-sent payments |
| PATCH | `/api/orders/:orderGroupId/cancel` | User or admin | `cancelOrder` | OrderGroup ID |
| PATCH | `/api/orders/:orderId/items/:variantId/cancel` | Seller | `cancelOrderItem` | cancellation status schema |
| GET | `/api/delivery/my-balance` | Driver | `getMyBalance` | — |
| GET | `/api/delivery/earnings-config` | Admin | `getDeliveryEarningsConfig` | — |
| PATCH | `/api/delivery/earnings-config/:deliveryType` | Admin | `updateDeliveryEarningsConfig` | stage percentage schema |
| GET | `/api/delivery/board` | Admin | `getDeliveryBoard` | Optional `hubRegionId`, `type`, `search`, `attention`, `selectedOrderIds`; filters ready legs via `isOrderEligibleForTaskType` and enriches Arabic region/city labels, group requirements, and task items |
| GET | `/api/delivery/` | Admin or driver | `getDeliveryTasks` | list filters (`status`, `type`, `driverId`, `search`, `page`, `limit`); drivers see own assigned tasks; admin response includes `statusCounts` and enriched task/item metadata |
| GET | `/api/delivery/:id` | Admin or assigned driver | `getDeliveryTask` | task ID |
| POST | `/api/delivery/` | Admin | `createDeliveryTask` | order IDs |
| PATCH | `/api/delivery/:id/assign` | Admin | `assignDeliveryTask` | task ID + driver ID |
| PATCH | `/api/delivery/:id/start` | Driver | `startDeliveryTask` | task ID |
| PATCH | `/api/delivery/:id/complete` | Driver | `completeDeliveryTask` | task ID + stage-specific completion schema |
| POST | `/api/delivery/:id/retry` | Admin | `retryFailedDeliveryTask` | task ID + retry schema |
| PATCH | `/api/delivery/:id/cancel` | Admin | `cancelDeliveryTask` | task ID |
| PATCH | `/api/delivery/:id/orders/:orderId/items/:variantId/cancel-unavailable` | Driver | `cancelUnavailableOrderItem` | task/order/variant IDs + reason |
| PATCH | `/api/delivery/:id/orders/:orderId/pickup-confirm` | Driver | `confirmOrderPickup` | task/order IDs |
| POST | `/api/delivery/driver/:id/payouts` | Admin | `createDriverPayout` | Idempotency-Key + payout schema |
| GET | `/api/delivery/driver/:id/balance` | Admin | `getDriverBalance` | Driver ID |
| GET | `/api/admin/overview` | Admin | `getAdminOverview` | Delegates to `adminOverview.service.js`; returns `metrics`, `weeklySeries` (7-day `Asia/Hebron`), `pendingStoresList`, `pendingDispatchOrders`, `failedDeliveryTasks`, `pendingAssignTasks`, `pendingWalletItems`, `recentAuditLogs` |
| GET | `/api/admin/audit-logs` | Admin | `listAuditLogs` | Paginated `AdminAuditLog` query (`page`, `limit`, `action`, `targetModel`) |
| GET | `/api/admin/settings/commission` | Admin | `getCommission` | — |
| PATCH | `/api/admin/settings/commission` | Admin | `updateCommission` | commission schema |

## Payment Accounts

| Method | Path | Access | Handler | Validation / notes |
|---|---|---|---|---|
| GET | `/api/payment-accounts` | Authenticated / Public | `listActivePaymentAccounts` | Auto-seeds default rails if collection is empty |
| GET | `/api/payment-accounts/admin` | Admin | `listAdminPaymentAccounts` | Lists all payment accounts including inactive |
| POST | `/api/payment-accounts/admin` | Admin | `createPaymentAccount` | Creates new payment account + records audit log |
| PATCH | `/api/payment-accounts/admin/:id` | Admin | `updatePaymentAccount` | Updates payment account + records audit log |
| PATCH | `/api/payment-accounts/admin/:id/toggle` | Admin | `togglePaymentAccountStatus` | Toggles active status + records audit log |

Sources: [`order.route.js`](../../backend/routes/order.route.js), [`controllers/order.controller.js`](../../backend/controllers/order.controller.js), [`delivery.route.js`](../../backend/routes/delivery.route.js), [`controllers/delivery.controller.js`](../../backend/controllers/delivery.controller.js), [`commission.route.js`](../../backend/routes/commission.route.js), [`controllers/commission.controller.js`](../../backend/controllers/commission.controller.js). Delivery request details and state rules: [lifecycle](../business/ORDER_DELIVERY_LIFECYCLE.md).

## Notifications

| Method | Path | Access | Handler | Validation / notes |
|---|---|---|---|---|
| GET | `/api/notifications` | Driver, seller, or admin | `getNotifications` | Optional `limit` (1–100, default 20) and opaque `cursor` |
| GET | `/api/notifications/unread-count` | Driver, seller, or admin | `getUnreadCount` | Counts only the authenticated user's unread notifications |
| PATCH | `/api/notifications/:id/read` | Driver, seller, or admin | `markNotificationRead` | Ownership-scoped; invalid or inaccessible IDs return `404` |

Source: [`routes/notification.route.js`](../../backend/routes/notification.route.js), [`controllers/notification.controller.js`](../../backend/controllers/notification.controller.js), [`services/notification.service.js`](../../backend/services/notification.service.js).

Notification list responses use `{ notifications, pagination: { nextCursor, hasMore } }` inside the project's direct success response envelope. Each notification exposes `_id`, `type`, `title`, `message`, `reference: { model, id }`, `isRead`, `readAt`, and `createdAt`. Supported types are `DELIVERY_TASK_ASSIGNED`, `STORE_NEW_ORDER`, `ADMIN_NEW_DEPOSIT`, `ADMIN_NEW_WITHDRAWAL`, and `ADMIN_TASK_FAILED`. Reference models are `DeliveryTask`, `Order`, and `Transaction`.

The cursor is an opaque base64url-encoded JSON value containing `createdAt` (ISO 8601) and `id` (MongoDB ObjectId). Clients should pass `nextCursor` unchanged; unread count is returned directly as `{ unreadCount }`; mark-read is returned directly as `{ notification }`.

## Route gaps worth noting

- There is no `/api/wallet/transactions`, `/api/wallet/user/transactions`, or `/api/products/mine` route.
- Idempotency-Key is required by the store and driver payout routes. It is not a universal wallet mutation requirement in the current route chain.
- Product status changes are handled through the seller product update route; no separate `/products/:id/status` route is registered.
- Exact per-handler response JSON remains handler-specific; check the linked controller when changing client contracts.
