# Active API Endpoint Matrix

Derived from route modules mounted in [`backend/app.js`](../../backend/app.js). “Public” means no `authenticate` middleware is in the route chain; request validators/handlers may still reject inputs. A validator reference points to the exact params/query/body rules; inspect the controller for response payload shape. All paths include `/api`.

## Authentication

| Method | Path | Access | Handler | Validation / notes |
|---|---|---|---|---|
| GET | `/api/auth/me` | Authenticated | `getMe` | `authenticate` |
| POST | `/api/auth/register` | Public | `register` | `registerLimiter`, `validateRegisterUser`; phone-only registration, sets `isPhoneVerified: false` & OTP cookie, or `409` `requiresVerification` + fresh SMS OTP if phone belongs to an unverified account |
| POST | `/api/auth/register/seller` | Public | `registerSeller` | `registerLimiter`, seller + store validators; phone-only registration, sets `isPhoneVerified: false` & OTP cookie, or `409` `requiresVerification` + fresh SMS OTP if phone belongs to an unverified account. When a general store supplies a category, registration updates its timestamp in the same transaction to serialize with deletion. Missing or deleting categories return 409 and roll back registration. |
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

### Session responses and eligibility

`GET /api/auth/me` reads the `accessToken` cookie and returns `200 { user, store? }` (customer responses may also contain `wallet`). `POST /api/auth/login` returns `200 { message: "تم تسجيل الدخول بنجاح.", user }` and session cookies. `POST /api/auth/refresh` reads `refreshToken`, rotates the existing token family and cookies, and returns `200 { message: "تم تحديث جلسة الدخول." }`. Paths, response fields and HTTP statuses are unchanged; user-facing messages are Arabic.

After valid seller credentials and phone verification the [login handler](../../backend/controllers/authController.js) can include `merchantApprovalStatus` (pending or rejected) in a 403 response without issuing a session. The frontend does not classify session denials by message text: a protected /me 401 with a refresh cookie may attempt one browser recovery; 403 receives generic access-denied feedback. The server never refreshes cookies. Only a verified active, nondeleted seller with an active, approved, nondeleted store enters the merchant workspace.

Sources: [middleware/auth.js](../../backend/middleware/auth.js), [controllers/authController.js](../../backend/controllers/authController.js), [controllers/user.controller.js](../../backend/controllers/user.controller.js).

## Coupons and influencer earnings

See [admin routes](../../backend/routes/admin.route.js), [user routes](../../backend/routes/user.route.js), [validation](../../backend/schemas/couponSchema.js) and [controller](../../backend/controllers/coupon.controller.js). Lists and histories use 20 rows per page. Monetary amounts are ILS numbers with at most two decimal places. The current user and login responses include an `isInfluencer` capability for customers.

| Method | Path | Access | Contract |
|---|---|---|---|
| GET | /api/admin/coupons | Admin | search, type, active, page. Returns coupons with populated storeIds, confirmed and usageCount (reserved plus used), and total. |
| POST | /api/admin/coupons | Admin | code, type, discountMethod (percentage with discountPercentage, fixed or delivery_discount with discountAmount, free_delivery without value). Optional isActive, startsAt, expiresAt, minimumOrderAmount, maximumDiscountAmount, usageLimit, deliveryArea (region ID and optional city ID, e.g. {"region":"central","city":"nuseirat"}). General codes always have one use per user. Legacy usageLimitPerUser accepts 1 or null only. Optional customerEligibility (all/first_order/returning/recent with registrationDays), storeScope (all, restaurants, stores for general stores only, or selected with storeIds array of valid unique IDs). See [defaults](../business/COUPONS.md#eligibility-and-calculation). Influencer type requires influencerId and fixedRewardAmount. Returns coupon. |
| PATCH | /api/admin/coupons/:id | Admin | Configuration fields only. Use null to clear deliveryArea, dates, global limit, cap or minimum. Switching method, audience or scope clears incompatible values. Returns coupon. |
| GET | /api/admin/coupons/:id/usages | Admin | page. Returns usages and total, including original discount and remaining group discount. |
| GET | /api/admin/influencers | Admin | search by phone or name, page. Returns influencers with active code, balances, counts and total. |
| POST | /api/admin/influencers | Admin | userId of an active verified customer. Returns user. |
| PATCH | /api/admin/influencers/:id | Admin | isActive toggles marketing. Returns user. |
| GET | /api/admin/influencers/:id | Admin | page and payoutPage. Returns influencer, usages, total, payouts and payoutCount. |
| POST | /api/admin/influencers/:id/payouts | Admin | Idempotency-Key, positive amount, payoutReference, ISO paidAt through now and optional notes. Returns payoutId and availableBalance. |
| GET | /api/users/me/influencer | User with profile | Own summary and histories. Same pagination. Omits customer identifiers, payment and group links, admin identity and notes. |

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

The admin users list already includes the persisted `User.addresses` array via [`listUsers`](../../backend/services/user.service.js). The [admin customers page](../../frontend/app/admin/customers/page.tsx) displays all nonempty saved addresses below each customer's contact details, resolves region/city IDs using the existing region catalog and marks `isDefault` addresses. Missing or empty addresses show an explicit placeholder. Unknown location IDs retain their stored values; the display does not substitute another city. These are account addresses, not order delivery snapshots or addresses stored only in a customer's browser. No additional API or address writes are involved.

## Catalog, categories and variants

Restaurant clients omit `categoryId` for both product creation and editing. The [product controller](../../backend/controllers/productController.js) reserves the active category with slug `restaurant-food` through the [existing reservation service](../../backend/services/product.service.js) when creating a meal. Missing or unavailable configuration returns 409. Editing does not silently reclassify older meals. The [restaurant editor](../../frontend/features/merchant/hooks/useProductCategories.ts) waits for the store type, then loads `GET /api/categories/restaurant-food` (`{category}`) under its own cache key. New meals can use the simple price path or send variants with attributes, prices and images, without stock.

The [category controller](../../backend/controllers/categoryController.js) includes this category in the admin list and excludes it from the public list. Direct lookup by slug remains available. Admins may edit the title, image and compatible attributes. The slug stays fixed. Deactivation and deletion return 409. [Registration](../../backend/controllers/authController.js) and general product reservations reject assignment of this category. See [regression tests](../../backend/tests/restaurantFoodCategory.test.js) and [initialization](../development/TESTING_DEPLOYMENT.md#restaurant-meals).

For restaurant products, the [public list and detail handlers](../../backend/controllers/productController.js) return `storeId.isOpen` using the [same pause and opening hours checks](../../backend/utils/storeHours.js) as the store endpoint. A paused restaurant's products remain visible with `isOpen: false`. The [catalog mapper](../../frontend/features/catalog/catalog.service.ts) passes this result to the product card and detail page. See [availability tests](../../backend/tests/restaurantProductAvailability.test.js).

For general stores, [variant PATCH validation](../../backend/schemas/variantSchema.js) accepts a nonnegative safe integer for `stock`, including compatible numeric strings. The optional `expectedStock` must be a nonnegative safe integer supplied as a JSON number alongside `stock`. Restaurants can edit variants without inventory. Inventory fields alone do not count as a restaurant edit.

The [variant controller](../../backend/controllers/variantController.js) preserves HTTP 409, `status` and the Arabic `msg` for inventory conflicts. The additional `code` distinguishes two cases.

| Code | Meaning | Merchant recovery |
|---|---|---|
| `VARIANT_STOCK_CHANGED` | The baseline differs from the stored quantity or the conditional stock write no longer matches. | [Reopen the editor](../../frontend/features/merchant/queries/saveEditedProduct.ts) to review current stock, even after earlier steps succeeded. The [inventory dialog](../../frontend/features/merchant/components/MerchantInventory.tsx) refreshes the list and retains the draft. |
| `VARIANT_STOCK_RESERVED` | The submitted quantity is below the reserved units observed before writing. | The inventory dialog prompts the seller to increase the quantity. |

Other 409 responses can indicate unrelated conflicts, including duplicate attributes or a concurrent gallery edit.

Admin category [POST and PATCH](../../backend/routes/categoryRoutes.js) accept JSON or multipart form data. In multipart requests use one optional file named `image` (JPEG, PNG or WebP, up to 10 MiB) and encode `variantAttributes` as a JSON array string. Do not send a file and a text image field together. The [validator](../../backend/schemas/categorySchema.js) also accepts an HTTPS URL or a root-relative path for existing API clients. The [admin form](../../frontend/features/admin/components/CategoryImageField.tsx) offers file uploads only. Omit `image` to preserve the previous image or send an empty string to clear it. An image-only PATCH is valid. Concurrent replacements detected during the database update return 409. The [handler](../../backend/controllers/categoryController.js) returns the public image string and keeps the provider ID private.

For non-restaurant `POST /api/products`, the submitted category takes precedence over the store default. The [validator](../../backend/schemas/productSchema.js) and [creation handler](../../backend/controllers/productController.js) use the store category only when the selection is empty or omitted. An unavailable selection fails without falling back. The reserved category determines both the accepted variant keys and the saved product category. Restaurants continue to reject category selection. See [regression tests](../../backend/tests/productCategorySelection.test.js).

| Method | Path | Access | Handler | Validation / middleware |
|---|---|---|---|---|
| GET | `/api/categories/` | Public | `getAllCategories` | — |
| GET | `/api/categories/:slug` | Public | `getCategoryBySlug` | `validateCategorySlug` |
| POST | `/api/categories/` | Admin | `createCategory` | `validateCategory()` |
| PATCH | `/api/categories/:id` | Admin | `updateCategory` | ID + `validateCategory(true)` |
| DELETE | `/api/categories/:id/variant-attributes/:attributeKey` | Admin | `deleteCategoryVariantAttribute` | `validateCategoryVariantAttribute` |
| DELETE | `/api/categories/:id` | Admin | `deleteCategory` | `validateCategoryId`. Returns 409 for existing product or store references, including soft-deleted records. |
| GET | `/api/products/` | Public | `getPublicProducts` | `validatePublicProductQuery` |
| GET | `/api/products/hero-slider` | Public | `getPublicHeroSlider` | Curated homepage Hero Slider items (max 5 eligible active/approved products with optional `badge`) |
| GET | `/api/products/seller` | Approved active seller | `getSellerProducts` | auth, seller role/store, `validateSellerProductQuery` |
| GET | `/api/products/admin/hero-slider` | Admin | `getAdminHeroSlider` | Returns `items[]` (configured slides + eligibility) and `maxItems` (`5`) |
| PUT | `/api/products/admin/hero-slider` | Admin | `updateAdminHeroSlider` | `validateHeroSliderUpdate` (`items[]` max 5, optional trimmed `badge` up to 60 chars) + records `hero_slider_updated` audit log |
| GET | `/api/products/admin` | Admin | `getAdminProducts` | auth, admin, `validateAdminProductQuery` (`search`, `approveStatus`, `storeId`, `categoryId`, `stockStatus`, `isFeatured`, `page`, `limit`); returns global `counts` |
| GET | `/api/products/admin/:id` | Admin | `getAdminProductById` | ID validator |
| POST | `/api/products/` | Approved active seller | `createProduct` | multipart `images` (max 5), optional zero-based `variants[].imageIndex` into those files, Cloudinary |
| GET | `/api/products/:id` | Public | `getPublicProduct` | `validateProductId` |
| PATCH | `/api/products/:id` | Approved active seller | `updateProduct` | multipart `images` (max 5), 409 on removal of a referenced image or concurrent gallery write, Cloudinary |
| PATCH | `/api/products/:id/approval` | Admin | `updateProductApproval` | ID + approval schema |
| PATCH | `/api/products/:id/featured` | Admin | `updateProductFeatured` | `validateProductId`, `validateProductFeatured` (`{ isFeatured: boolean }`) + records `product_featured` audit log |
| DELETE | `/api/products/:id` | Approved active seller | `deleteProduct` | ID validator |
| POST | `/api/products/:id/variants` | Approved active seller | `createVariants` | JSON or multipart `image` (max 8), optional `imageRef` or `uploadIndex` |
| PATCH | `/api/products/:id/variants` | Approved active seller | `updateVariants` | JSON or multipart `image` (max 8), optional `imageRef` or `uploadIndex`, [patch schema](../../backend/schemas/variantSchema.js), optional nonnegative integer `expectedStock` alongside `stock`, 409 on stale stock or conflict with reserved units, Cloudinary |
| PATCH | `/api/products/:id/variants/approval` | Admin | `updateVariantsApproval` | ID + approval schema |
| DELETE | `/api/products/:id/variants` | Approved active seller | `deleteVariants` | ID + batch IDs |

Sources: [`productRoutes.js`](../../backend/routes/productRoutes.js), [`productController.js`](../../backend/controllers/productController.js), [`variantRoutes.js`](../../backend/routes/variantRoutes.js), [`variantController.js`](../../backend/controllers/variantController.js), [`categoryRoutes.js`](../../backend/routes/categoryRoutes.js), [`categoryController.js`](../../backend/controllers/categoryController.js), schemas in [`backend/schemas/`](../../backend/schemas/).

## Stores

| Method | Path | Access | Handler | Validation |
|---|---|---|---|---|
| GET | `/api/stores/` | Public | `getPublicStores` | — |
| GET | `/api/stores/me` | Seller role | `getMyStore` | auth; seller eligibility enforced by auth middleware |
| GET | `/api/stores/admin` | Admin | `getAdminStores` | admin-store query schema; returns `stores`, `count`, `counts` (`total`, `approved`, `pending`, `rejected`), and `pagination` |
| GET | `/api/stores/:id` | Public | `getPublicStore` | Store ID |
| PATCH | `/api/stores/me` | Seller role | `updateMyStore` | [Store address validation](../../backend/schemas/storeSchema.js). A pickup location change with open orders returns 409. |
| POST | `/api/stores/me/logo` | Seller role | `uploadStoreLogo` | `multipart` field `logo` (single image) through the shared multer + Cloudinary upload middleware; returns the hosted `{logo}` URL only — persistence stays with `PATCH /api/stores/me` (`logo` field, `''` removes it) |
| GET | `/api/stores/me/payout-accounts` | Seller | `getPayoutAccounts` | Own store, returns `{storeId, revision, accounts}`. Older stores start at revision 0 with an empty list |
| PATCH | `/api/stores/me/payout-accounts` | Seller | `updatePayoutAccounts` | Replace own list with `{storeId, revision, accounts}`. Entries have `transferProvider`, `accountName`, `accountNumber`. [Validation](../../backend/schemas/storeSchema.js) rejects provider duplicates ignoring number whitespace and case. [Handler](../../backend/controllers/storeController.js) increments revision atomically and rejects mismatches with 409 |
| GET | `/api/stores/:id/payout-accounts` | Admin | `getPayoutAccounts` | Store ID, same private response as seller read |
| GET | `/api/stores/me/balance` | Seller role | `getMyStoreBalance` | Embedded store `{pending, available}` balance |
| GET | `/api/stores/me/transactions` | Seller role | `getMyStoreTransactions` | Store transaction-history schema (`type/status/page/limit/sortOrder`); each non-payout row carries `relatedOrder` (`_id`, `orderGroupId`, `status`, `subtotal`, `deliveredAt`, `createdAt`, `orderNumber` when present) |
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

Seller registration requires `store.address`. On `PATCH /api/stores/me`, omit `address` to leave it unchanged. If present, supply the full address even for a text-only edit. The [store validators](../../backend/schemas/storeSchema.js) and [shared address checks](../../backend/schemas/addressValidator.js) require an active region, a city in that region, at least five characters in the trimmed `detailedAddress`, and both coordinates. The inclusive bounds match the [map](../../frontend/shared/lib/geolocation.ts) at latitude 31.18–31.62 and longitude 34.15–34.60. These bounds do not establish city or governorate membership. The [editor](../../frontend/features/merchant/components/MerchantStoreAddressSection.tsx) treats the nearest city as a suggestion.

The [profile service](../../backend/services/store.service.js) checks the current pickup location and writes the profile in one transaction for address edits. With any open order, changing region, city, latitude or longitude rejects the entire update with HTTP 409. A valid address with the same location and a new description is allowed. Other profile edits can omit the address and skip this check.

| Method | Path | Access | Handler | Validation |
|---|---|---|---|---|
| POST | `/api/regions/` | Admin | `createRegion` | [Creation](../../backend/controllers/regionController.js) uses the explicit `isActive` value when supplied. The [admin form](../../frontend/app/admin/logistics/page.tsx) omits it to inherit [initial defaults](../../backend/constants/gaza-regions.js), currently active only for `central`. Existing rows are unchanged. |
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

[Cart responses](../../backend/services/cart.service.js) keep items from temporarily paused stores and set `unavailableReason` and `product.inStock: false`. The [quick cart](../../frontend/components/cart/CartQuickDrawer.tsx) and [full cart](../../frontend/app/cart/page.tsx) use the same [checkout eligibility](../../frontend/context/CartContext.tsx). Refreshing the cart after reopening rechecks availability without changing the saved quantities.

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
| GET | `/api/transactions/admin` | Admin | `listTransactions` | transaction filters (`status`, comma-separated `type`, `search`, `createdFrom`, `createdTo`, `offset`, `limit`); populates `userId`/`storeId`/`verifiedBy` and returns `summary` plus global `pendingSummary` |
| GET | `/api/transactions/:id` | Authenticated owner or admin | `getTransaction` | Transaction ID; handler scopes non-admin to owner |
| POST | `/api/deposits/` | User | `createDepositRequest` | `Idempotency-Key`, multipart `proofImage`, deposit schema, pre-upload pending check (`409` if user already has a `pending` deposit), Cloudinary |
| PATCH | `/api/deposits/:id/approve` | Admin | `approveDepositRequest` | deposit approval schema |
| PATCH | `/api/deposits/:id/reject` | Admin | `rejectDepositRequest` | deposit action schema |
| POST | `/api/withdrawals/` | User | `createWithdrawalRequest` | `Idempotency-Key`, withdrawal schema (`409` if user already has a `pending` withdrawal) |
| PATCH | `/api/withdrawals/:id/approve` | Admin | `approveWithdrawalRequest` | withdrawal action schema |
| PATCH | `/api/withdrawals/:id/reject` | Admin | `rejectWithdrawalRequest` | withdrawal action schema |

Sources: [`cart.route.js`](../../backend/routes/cart.route.js), [`controllers/cart.controller.js`](../../backend/controllers/cart.controller.js), [`wishlist.route.js`](../../backend/routes/wishlist.route.js), [`controllers/wishlist.controller.js`](../../backend/controllers/wishlist.controller.js), [`walletRoutes.js`](../../backend/routes/walletRoutes.js), [`controllers/walletController.js`](../../backend/controllers/walletController.js), [`transactions.route.js`](../../backend/routes/transactions.route.js), [`controllers/transaction.controller.js`](../../backend/controllers/transaction.controller.js), [`deposit.route.js`](../../backend/routes/deposit.route.js), [`controllers/deposit.controller.js`](../../backend/controllers/deposit.controller.js), [`withdrawal.route.js`](../../backend/routes/withdrawal.route.js), [`controllers/withdrawal.controller.js`](../../backend/controllers/withdrawal.controller.js).

## Orders, delivery and admin settings

The [checkout schema](../../backend/schemas/orderSchema.js) accepts optional plain text `customerNote` for one store. For multiple stores send `customerNotesByStore` instead, e.g. `{"customerNotesByStore":{"64b000000000000000000001":"بدون بصل"}}`. Keys are lowercase store IDs from this cart. Omit stores without notes. [Validation](../../backend/utils/orderNotes.js) rejects non-string values, lengths above 500, conflicting fields, and ambiguous nonempty single notes. Each authorized order list/detail entry carries only its own `customerNote`, which may be missing on old records.

[Scheduled restaurant orders](../business/SCHEDULED_ORDERS.md) describes the optional `orderTiming` and `scheduledAt` on quote and checkout, group summaries, Jawwal Pay snapshot, delivery board eligibility and 409 response examples.

| Method | Path | Access | Handler | Validation / notes |
|---|---|---|---|---|
| GET | `/api/orders/` | User | `getOrders` | order list query; attaches `orderGroup` summary (`subtotal`, `deliveryFee`, `totalAmount`, statuses) |
| GET | `/api/orders/store` | Seller | `getStoreOrders` | order list query; attaches `orderGroup` summary; seller requests omit `deliveryPhone` and `userId.phoneNumber` |
| GET | `/api/orders/admin` | Admin | `getOrders` | order list query; attaches `orderGroup` summary, resolved `deliveryRegionName`/`deliveryCityName`, `statusCounts`, and financial `summary` |
| POST | `/api/orders/calculate-total` | User | `calculateOrderTotal` | Optional couponCode. Returns totals with subtotal, rounded deliveryFee, totalAmount and, if applied, couponCode, discountMethod, eligibleSubtotal, productsDiscount, deliveryDiscount, finalDeliveryFee, couponDiscountAmount and percentage where applicable. No reservation. |
| GET | `/api/orders/:id` | User, seller or admin | `getOrderById` | Order ID; populates `storeId` / `userId` and attaches `orderGroup` summary; seller requests omit `deliveryPhone` and `userId.phoneNumber` |
| POST | `/api/orders/` | User | `placeOrder` | `Idempotency-Key` + checkout schema with optional deliveryRecipientName. When couponCode is present, expectedTotalAmount is required. The server revalidates prices and reserves atomically. |
| POST | `/api/orders/jawwal-pay/payments/:paymentId/confirm` | User | `confirmPayment` | Payment ownership + OTP schema + payment rate limiter; validates provider paid details before the shared settlement path |
| GET | `/api/orders/jawwal-pay/payments/:paymentId` | User | `getPayment` | Payment ownership + payment rate limiter; queries provider status and reconciles only verified paid/terminal states |
| POST | `/api/orders/jawwal-pay/payments/:paymentId/cancel` | User | `cancelPayment` | Payment ownership + payment rate limiter; provider cancellation is allowed only for pending/OTP-sent payments |
| PATCH | `/api/orders/:orderGroupId/cancel` | User, seller or admin | `cancelOrder` | OrderGroup ID; seller responses omit `deliveryPhone` |
| PATCH | `/api/orders/:orderId/items/:variantId/cancel` | Seller | `cancelOrderItem` | cancellation status schema; seller responses omit `deliveryPhone` |
| PATCH | `/api/orders/:id/accept` | Seller or Admin | `acceptOrder` | Restaurant Order must be paid and `pending`; shared lifecycle service |
| PATCH | `/api/orders/:id/ready` | Seller or Admin | `markOrderReady` | Restaurant Order must be paid and `preparing`; creates direct delivery when due or records deferred dispatch |
| GET | `/api/delivery/my-balance` | Driver | `getMyBalance` | — |
| GET | `/api/delivery/earnings-config` | Admin | `getDeliveryEarningsConfig` | — |
| PATCH | `/api/delivery/earnings-config/:deliveryType` | Admin | `updateDeliveryEarningsConfig` | stage percentage schema |
| GET | `/api/delivery/board` | Admin | `getDeliveryBoard` | Optional `hubRegionId`, `type`, `search`, `attention`, `selectedOrderIds`; filters ready legs via `isOrderEligibleForTaskType` and enriches Arabic region/city labels, group requirements, and task items |
| GET | `/api/delivery/` | Admin or driver | `getDeliveryTasks` | list filters (`status`, `type`, `driverId`, `search`, `page`, `limit`); drivers see own assigned tasks; admin response includes `statusCounts` and enriched task/item metadata |
| GET | `/api/delivery/:id` | Admin or assigned driver | `getDeliveryTask` | task ID |
| POST | `/api/delivery/` | Admin | `createDeliveryTask` | order IDs and optional driver. All scheduled groups must be due, including retries |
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
| GET | `/api/admin/notifications/promo-stats` | Admin | `getPromoNotificationStats` | Returns `pushEnabled`, customer counts, and `audiences` map for customers, general stores, restaurants, and drivers |
| POST | `/api/admin/notifications/promo` | Admin | `sendPromoNotification` | `validatePromoCampaign`; creates `PROMO_CAMPAIGN` notifications/Web Push jobs for `all_subscribed`, `no_orders`, `sellers_all`, `sellers_general`, `sellers_restaurant`, `drivers`, `specific_store` (`targetId` = Store ID), or `specific_driver` (`targetId` = User ID) and records audit log |

## Payment Accounts

| Method | Path | Access | Handler | Validation / notes |
|---|---|---|---|---|
| GET | `/api/payment-accounts` | Authenticated / Public | `listActivePaymentAccounts` | Auto-seeds default rails if collection is empty |
| GET | `/api/payment-accounts/admin` | Admin | `listAdminPaymentAccounts` | Lists all payment accounts including inactive |
| POST | `/api/payment-accounts/admin` | Admin | `createPaymentAccount` | Creates new payment account + records audit log |
| PATCH | `/api/payment-accounts/admin/:id` | Admin | `updatePaymentAccount` | Updates payment account + records audit log |
| PATCH | `/api/payment-accounts/admin/:id/status` | Admin | `togglePaymentAccountStatus` | Toggles active status + records audit log |

Sources: [`order.route.js`](../../backend/routes/order.route.js), [`controllers/order.controller.js`](../../backend/controllers/order.controller.js), [`delivery.route.js`](../../backend/routes/delivery.route.js), [`controllers/delivery.controller.js`](../../backend/controllers/delivery.controller.js), [`admin.route.js`](../../backend/routes/admin.route.js), [`controllers/admin.controller.js`](../../backend/controllers/admin.controller.js). Delivery request details and state rules: [lifecycle](../business/ORDER_DELIVERY_LIFECYCLE.md).

## Notifications

The [push router](../../backend/routes/push.route.js) under [notifications](../../backend/routes/notification.route.js) accepts authenticated sellers, drivers and customers. Customers can manage push subscriptions but cannot access the notification inbox. The [controller](../../backend/controllers/push.controller.js) uses the current account and session family. Subscription is limited to 12 requests per minute per account and returns 503 when configuration is missing.

| Method | Path | Input | Success data |
|---|---|---|---|
| GET | `/api/notifications/push` | None | `{ publicKey }` or null key if disabled |
| POST | `/api/notifications/push` | Browser subscription JSON with endpoint and keys | `{ subscribed: true }` |
| POST | `/api/notifications/push/remove` | `{ endpoint }` | `{ subscribed: false }` |

| Method | Path | Access | Handler | Validation / notes |
|---|---|---|---|---|
| GET | `/api/notifications` | Driver, seller, or admin | `getNotifications` | Optional `limit` (1–100, default 20) and opaque `cursor` |
| GET | `/api/notifications/unread-count` | Driver, seller, or admin | `getUnreadCount` | Counts only the authenticated user's unread notifications |
| PATCH | `/api/notifications/:id/read` | Driver, seller, or admin | `markNotificationRead` | Ownership-scoped; invalid or inaccessible IDs return `404` |

Source: [`routes/notification.route.js`](../../backend/routes/notification.route.js), [`controllers/notification.controller.js`](../../backend/controllers/notification.controller.js), [`services/notification.service.js`](../../backend/services/notification.service.js).

Notification list responses use `{ notifications, pagination: { nextCursor, hasMore } }` inside the project's direct success response envelope. Each notification exposes `_id`, `type`, `title`, `message`, `reference: { model, id }`, `isRead`, `readAt`, and `createdAt`. Inbox event types include `DELIVERY_TASK_ASSIGNED`, `DELIVERY_TASK_CANCELLED`, `STORE_NEW_ORDER`, `ADMIN_NEW_DEPOSIT`, `ADMIN_NEW_WITHDRAWAL`, and `ADMIN_TASK_FAILED`. Reference models are `DeliveryTask`, `Order`, and `Transaction`. See [event definitions](../../backend/constants/enums.js) and [customer push events](../business/ORDER_DELIVERY_LIFECYCLE.md#customer-and-driver-alerts).

The cursor is an opaque base64url-encoded JSON value containing `createdAt` (ISO 8601) and `id` (MongoDB ObjectId). Clients should pass `nextCursor` unchanged; unread count is returned directly as `{ unreadCount }`; mark-read is returned directly as `{ notification }`.

## Store sections

[Seller section routes](../../backend/routes/storeRoutes.js) require an authenticated seller and the seller’s active, approved store.

| Method | Path | Behavior |
|---|---|---|
| GET | `/api/stores/me/sections` | Ordered `sections` with IDs and names and a private `revision` |
| GET | `/api/stores/me/sections/counts` | Private seller product totals by stored section ID in `counts`, including the key `"null"` for absent IDs. The manager combines missing and retired IDs as unassigned. |
| PATCH | `/api/stores/me/sections` | Replace the ordered list with `{ revision, sections }`. Omit an entry ID for a new section. Exclude a previous entry to remove it. Stale revisions return 409. Names are trimmed and unique within the store. |
| PATCH | `/api/stores/me/sections/products` | Move up to 100 distinct existing seller products with `{ productIds, sectionId }`. Use null to unassign. The batch fails if any ID is missing or belongs to another store. |

The [seller product list](../../backend/services/product.service.js) accepts `sectionId` with a current store section ID or `unassigned` (missing, null, or deleted reference). The optional `excludeSectionId` omits products already in the destination section. Both filters apply before pagination. Counts cover all nondeleted seller products regardless of storefront visibility. See the [section routes](../../backend/routes/storeRoutes.js).

Product create and patch accept an optional store-owned `sectionId`. Omitting it preserves an existing assignment on edit. JSON null or an empty multipart section value unassigns the product. The public store detail exposes the ordered section list without its private revision. [Store section service](../../backend/services/storeSections.service.js).

## Reviews

| Method | Path | Access | Handler | Validation / notes |
|---|---|---|---|---|
| GET | `/api/reviews/product/:productId` | Public | `getProductReviews` | Product ID; `page` (default 1), `limit` (default 10, max 50); newest first; returns limited reviewer names, rating summary and pagination. Returns 404 when the product is unavailable on the public detail page |
| GET | `/api/reviews/product/:productId/status` | User | `getProductReviewStatus` | Returns `reviewed` with the caller’s review, `eligible` with a delivered order ID, or `ineligible` |
| POST | `/api/reviews` | User | `createReview` | Product ID, Order ID, integer rating 1–5, optional comment up to 1000 characters; owner, delivered status, active purchased item, and duplicate checks |
| PATCH | `/api/reviews/:reviewId` | User | `updateReview` | Review ID; only rating and/or comment can change |
| DELETE | `/api/reviews/:reviewId` | User | `deleteReview` | Review ID; owner-only |
| GET | `/api/reviews/my-reviews` | User | `getMyReviews` | Paginated, newest first; includes limited product title/images |
| GET | `/api/reviews/eligible-products` | User | `getEligibleProducts` | Paginated aggregate of the user's delivered Orders and active items, excluding products already reviewed |

Sources: [`review.route.js`](../../backend/routes/review.route.js), [`review.controller.js`](../../backend/controllers/review.controller.js), [`review.service.js`](../../backend/services/review.service.js), [`reviewSchema.js`](../../backend/schemas/reviewSchema.js).

## Returns and Exchanges

| Method | Path | Access | Handler | Validation / notes |
|---|---|---|---|---|
| GET | `/api/returns/settings` | Public | `getSettings` | Returns `{ returnsEnabled, returnWindowHours, earningHoldHours, driverDeliverySharePercentage }` |
| PATCH | `/api/returns/settings` | Admin | `updateSettings` | Updates `returnsEnabled`, `returnWindowHours` (`1`–`720`), and `earningHoldHours` (`0`–`720`) |
| GET | `/api/returns/admin` | Admin | `getAdminReturnRequests` | Paginated admin settlements log (`status`, `type`, `storeId`, `search`, `page`, `limit`) + global `summary` |
| GET | `/api/returns/admin/order-lookup` | Admin | `lookupOrdersForSettlement` | Searches delivered `general` Store orders (`query` by order number, orderGroupId, phone, or customer name) and returns snapshot/hold/store balance data |
| POST | `/api/returns/admin/orders/:orderId/hold` | Admin | `toggleOrderEarningHold` | Freezes or unfreezes an order's earning release (`frozen: boolean`, optional `reason`) |
| POST | `/api/returns/admin/settle` | Admin | `executeAdminSettlement` | Atomic idempotent Admin settlement (`type: 'exchange' \| 'return' \| 'compensation'`, `faultParty: 'merchant' \| 'customer' \| 'platform'`, `liabilityParty: 'merchant' \| 'platform'`, `restoreStock`, optional `driverId`, `Idempotency-Key` / `idempotencyKey`) |
| PATCH | `/api/returns/admin/:id/close` | Admin | `closeLegacyReturnRequest` | Closes open legacy pre-migration customer requests (`status: 'rejected' \| 'cancelled'`) |
| GET | `/api/returns/my` | User | `getMyReturnRequests` | Customer read-only settlement history (`status`, `type`, `orderId`, `page`, `limit`) |
| GET | `/api/returns/store` | Seller | `getStoreReturnRequests` | Seller's read-only store settlements & deductions log (`status`, `type`, `page`, `limit`) plus live `storeBalance: { pending, available, debt }` |
| GET | `/api/returns/:id` | User, Seller, or Admin | `getReturnRequestById` | Ownership/store-scoped populated settlement detail |

Sources: [`returnRequest.route.js`](../../backend/routes/returnRequest.route.js), [`returnRequest.controller.js`](../../backend/controllers/returnRequest.controller.js), [`returnRequest.service.js`](../../backend/services/returnRequest.service.js).

Review writes update the Review and Product rating counters in `withMongoTransaction`; the active deployment must support MongoDB transactions. The Product's pre-existing plural `ratingsAverage`/`ratingsQuantity` fields are not updated by this module; the review API returns the new singular `ratingAverage`/`ratingCount` values.

## Route gaps worth noting

- There is no `/api/wallet/transactions`, `/api/wallet/user/transactions`, or `/api/products/mine` route.
- Idempotency-Key is required by the store and driver payout routes. It is not a universal wallet mutation requirement in the current route chain.
- Product status changes are handled through the seller product update route; no separate `/products/:id/status` route is registered.
- Exact per-handler response JSON remains handler-specific; check the linked controller when changing client contracts.

The merchant products route at `/merchant/products` uses the paginated seller product API with server-side search, status, approval, stock and sort filters. The out-of-stock dashboard link maps to the API's sellable-product filter; the variant alert has no equivalent list filter and shows a recovery state. The stock dialog sends changed variant quantities in one `PATCH /api/products/:id/variants` call (the handler applies them inside a single Mongo transaction), followed by a seller product update with `status` when visibility changed. If the stock request succeeds but visibility fails, the dialog reports the partial save, refreshes affected queries and retries only remaining changes. Unsaved changes require confirmation before leaving the dialog. Product editor return links preserve the list query. Sources: [inventory UI](../../frontend/features/merchant/components/MerchantInventory.tsx), [inventory service](../../frontend/features/merchant/services/merchantInventory.service.ts), [variant controller](../../backend/controllers/variantController.js), [product schema](../../backend/schemas/productSchema.js).

On product creation, the editor uploads the gallery once. Each variant can select a file by zero-based `imageIndex` in the original upload order. An omitted index selects the cover. Invalid indexes fail [validation](../../backend/schemas/productSchema.js) before Cloudinary upload. Only independent files and status changes require follow-up variant requests.

Variant POST and PATCH accept `imageRef` for an exact URL in this product’s current gallery or nondeleted variants. Multipart clients send a JSON `variants` array and up to eight `image` files. Multiple rows may reference the same file by zero-based `uploadIndex`. With explicit mapping, every file must be used and no row may specify both sources or legacy `image`. Rows without a source use the cover on creation and retain their current image on update. Without explicit mapping, legacy positional file handling remains supported. Responses include `uploadedImages` in file order for reuse across requests. See [validation](../../backend/schemas/variantSchema.js) and [resolution](../../backend/utils/images.js). Status-only updates use JSON. If a later batch fails, the product remains saved. The editor retains its ID, invalidates the product queries, and retries the unconfirmed batch on that product. If the create response is uncertain, the editor asks the merchant to check the list before starting another create request. Recovery files and pending batches live in the current page. After a reload, a session marker prompts the merchant to review the existing product. See the [editor service](../../frontend/features/merchant/services/merchant.service.ts), [editor hook](../../frontend/features/merchant/hooks/useProductEditor.ts), [variant routes](../../backend/routes/variantRoutes.js), [variant controller](../../backend/controllers/variantController.js), and [variant payload parser](../../backend/utils/variant.js).

The product editor reloads the owned product from the seller API when opened and scopes the detail cache to the store. Edit saves send changed base fields and supported variant changes. New variants default to the cover unless given an image reference or uploaded file. Deleting a variant requires explicit removal. The editor can update stock and compare-at price for existing variants, including clearing the latter with `null`. Both inventory and editor send the baseline quantity on changed stock. The transactional PATCH checks it at write time. The editor and server protect gallery images referenced by persisted variants. Save the replacement first, then remove the old image. Gallery changes and variant image writes check the product timestamp and return 409 for stale writes. When adding and reordering gallery files, the editor uses the returned image URLs for a follow-up order update. A definite later rejection can resume from the first unapplied step. Uncertain edits and stock conflicts require review and reopening. Pending files and edit steps live in memory. See the [edit save](../../frontend/features/merchant/queries/saveEditedProduct.ts), [editor hook](../../frontend/features/merchant/hooks/useProductEditor.ts), [merchant service](../../frontend/features/merchant/services/merchant.service.ts), [product service](../../backend/services/product.service.js), and [variant controller](../../backend/controllers/variantController.js).

The edit form previews option changes beside the picker and requires the merchant to apply or revert them before saving. Deselecting values can remove matching rows. Removing saved rows requires confirmation and stages their IDs until save. Selecting those values again restores the saved rows and their draft fields. The planner keeps manual draft rows and the default row of a simple product. Applying option changes requires at least one option with a value. See the [option planner](../../frontend/features/merchant/hooks/editOptionPlan.ts) and [picker](../../frontend/features/merchant/components/product-editor/ProductOptionPicker.tsx).

The inventory list requests 10 products per page; the editor reconstructs the same page size when resolving a return query. General-store inventory summaries use `GET /api/stores/me/dashboard` and `GET /api/products/seller?stockStatus=out_of_stock&limit=1`. The restaurant dashboard retains product/variant counts but returns zero-valued inventory counters because restaurant products are not inventory-managed; the frontend should omit those counters for restaurant stores. Stock and visibility saves and editor saves/deletes invalidate the relevant summary queries, including partial editor saves. Sources: [inventory UI](../../frontend/features/merchant/components/MerchantInventory.tsx), [merchant queries](../../frontend/features/merchant/queries/useMerchantQueries.ts), [product service](../../backend/services/product.service.js).

The general store create form reads active categories from `GET /api/categories`. It shows a retry action when loading fails or the response contains no categories. The create handler checks that the selected category is available in the loaded list before posting and keeps the draft when the merchant retries the category request. See the [category query](../../frontend/features/merchant/hooks/useProductCategories.ts), [product details fields](../../frontend/features/merchant/components/product-editor/ProductDetailsFields.tsx), [editor hook](../../frontend/features/merchant/hooks/useProductEditor.ts), and [category controller](../../backend/controllers/categoryController.js).
