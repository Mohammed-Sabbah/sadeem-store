# Database Models, Relations, and Integrity

Each [Order](../../backend/models/order.model.js) can hold one immutable `customerNote` (trimmed string, maximum 500 UTF-16 code units, default empty). Queries exclude it by default. [Order reads](../../backend/services/order.service.js) include it for authorized customers, sellers and admins. Older records can omit it without migration.

MongoDB with Mongoose 8 is the persistence layer. The source does not explicitly configure collection names; Mongoose derives them from model names. Exact deployed collection naming is therefore not independently verified here. Most business records use timestamps. No migration framework or schema migration files were found.

Store sections are embedded in the [Store model](../../backend/models/Store.js) in display order with stable IDs and a private optimistic revision. The [Product model](../../backend/models/Product.js) has an optional `sectionId`. No migration is needed for existing documents. If a section is removed, any references to that ID are treated as unassigned. Removed IDs cannot be reused by the seller.

[Coupon index rollout and checks](../business/COUPONS.md#release-checklist) must precede enabling campaigns. Optional fields extend User with a hidden influencerProfile, OrderGroup with couponUsageId, couponCode, couponDiscountPercentage, couponDiscountAmount, returnedCouponDiscount and originalPaidAmount, and Transaction with payoutReference, paidAt and payoutNotes. JawwalPayment uses its existing checkoutPayload.

## Model reference

| Model | Important fields and constraints |
|---|---|
| [Coupon](../../backend/models/Coupon.model.js) | Normalized unique code, immutable type and owner, method, percentage or amount, optional start/expiry/minimum/cap, customer eligibility and registration window, store scope (all, restaurants, stores, selected) and references, optional deliveryArea with region ID and optional city ID, total limit and fixed one-use policy, fixed influencer reward and active switch. One active code per influencer. |
| [CouponUsage](../../backend/models/CouponUsage.model.js) | Immutable historical snapshot and line shares, customer, owner, group and payment links, reservation/use/release timestamps and reward reference. Snapshot records method, eligible subtotal, product and delivery discounts, store and eligibility per line. Partial indexes protect occupied singleUse general slots, firstOrder across codes and influencer across codes. Limit checks include unmarked historical records. |
| `User` | `name`, unique normalized `phoneNumber`, hidden `password`, embedded `addresses[]`, role/status enums, `isPhoneVerified`, `mustChangePassword`, `isDeleted`; timestamps; compound status/role index |
| `Store` | unique `ownerId → User`, name/logo/description, `storeType`, optional `categoryId → Category`, embedded address, [private](../../backend/models/Store.js) `payoutAccounts` and `payoutAccountsRevision` excluded by default, embedded nonnegative `{pending, available}` balance, status, approval status, `isDeleted`; timestamps |
| [`Category`](../../backend/models/Category.js) | title, unique indexed `slug`, optional `image` URL/path, hidden `imagePublicId` for server-managed uploads, embedded `variantAttributes[]` (`name/key/type/values`), `isActive`, hidden `isDeleting/assignmentCount`; timestamps |
| `Product` | indexed `storeId → Store`, title (max 160), description (max 3000), indexed `categoryId → Category`, image URL array, status/approval/reject reason/`isFeatured`/soft-delete flag; cached `ratingAverage`, `ratingCount`, `ratingSum`; timestamps and listing indexes. Existing `ratingsAverage` and `ratingsQuantity` fields remain separate and are not maintained by Reviews. |
| `Variant` | `productId → Product`, attributes Map of Mixed values, positive price, optional compare-at price, optional nonnegative integer `stock` and `reservedStock` (used for general marketplace products; restaurant variants omit inventory), required image unless deleted, status/approval/reject reason, soft-delete, derived `variantKey`; unique partial `(productId, variantKey)` index for nondeleted nonempty keys |
| `Cart` | unique `userId` (service treats as customer account), `revision`, embedded items `(variantId, quantity 1..1000, cached price/knownPrice/title)`; timestamps |
| `Wishlist` | unique `userId` (service treats as customer account), `revision`, embedded items `(productId, cached title)`; timestamps |
| `Review` | `productId → Product`, `userId → User`, `orderId → Order`, integer rating 1–5, optional trimmed comment (max 1000); timestamps; unique `(productId, userId)` and product/user newest-first indexes |
| [OrderGroup](../../backend/models/OrderGroup.model.js) | [Scheduling](../business/SCHEDULED_ORDERS.md) uses immutable `orderTiming` (default `immediate`) and `scheduledAt` (UTC Date, default null), internal `pendingRestaurantDispatch` and a partial scheduledAt index for pending dispatches. `userId → User`, `orders[] → Order`, embedded delivery address/phone, subtotal/fee/total, payment method/status, `walletTransactionId` declared as ref `WalletTransaction`, status/cancellation fields; timestamps and list indexes |
| `Order` | `orderGroupId → OrderGroup`, `storeId → Store`, `userId → User`, embedded item snapshots, delivery address/phone, embedded delivery-plan snapshot/legs, subtotal/payment/order status, cancellation/delivery dates, financial snapshot; timestamps and store/status indexes, plus a customer/status/delivery-date index for [review eligibility](../../backend/services/review.service.js) |
| `DeliveryTask` | stage type, location snapshots, embedded task items `(orderId, legId, outcome, pickup time, driver earning)`, hidden verification-code records, total earning, `driverId → User`, status/timestamps/failure/cancellation metadata, `createdBy → User`; partial uniqueness guards active task assignment by leg (`items.legId`) |
| [Notification](../../backend/models/Notification.model.js) | `recipientId → User`, `recipientRole`, `type`, localized title/message, reference, unique `eventKey`, `isRead`, `readAt`, timestamps. Optional merchant, driver and customer dispatch fields include sparse-indexed `pushAt`, `pushAttempts` and `pushedDevices`. |
| [OrderSms](../../backend/models/OrderSms.model.js) | The unique pair of OrderGroup and recipient ID allows one job per seller and one admin job with an absent recipient ID. The [dispatcher](../../backend/services/orderSms.service.js) removes the message on claim and uses the seller account or the configured admin number. Indexed by status and creation time. |
| [PushSubscription](../../backend/models/PushSubscription.model.js) | Indexed `recipientId → User`, refresh session `familyId`, unique endpoint, browser keys and timestamps. Keep subscription material private. |
| `Wallet` | unique `userId → User`, stored nonnegative `withdrawableBalance` and `storeCreditBalance`, currency/status/frozen flag; `totalBalance` is a virtual sum; timestamps |
| `Transaction` | optional wallet/store refs; required user/type/immutable positive amount/status; immutable balance allocations; balance type, audit actors, proof/payout details, idempotency/reference fields, immutable commission snapshot fields; indexes include partial unique nonempty idempotency key and partial unique `(userId, type)` for `pending` `deposit`/`withdrawal` requests |
| `WalletIdempotency` | user, key, request hash, cached result; unique `(userId,key)` |
| `RefreshToken` | user, unique token hash and `jti`, family id, indexed TTL expiry and revocation date; timestamps |
| `JawwalPayment` | user, stable provider/external idempotency references, amount/currency/mobile, provider status and paid identifiers, inventory reservation/settlement claim timestamps, unique provider reference and external-reference constraints |
| `otp` | user, purpose, destination, hidden OTP/session/reset hashes, expiry TTL, attempts and verified flag; unique `(userId,purpose)` |
| `Region` | string id (unique/indexed), name, active flag, optional center and embedded city records; timestamps |
| `Hub` | name, embedded address, active flag; unique index on `address.region`; timestamps |
| `DeliveryEarningsConfig` | unique delivery type and embedded stage percentages; timestamps |
| [`PlatformSetting`](../../backend/models/PlatformSetting.model.js) | singleton `key` (`"global"`), returns & hold policy fields (`returnsEnabled`, `returnWindowHours`, `earningHoldHours`, `driverDeliverySharePercentage`), curated `heroSliderItems[]` (`productId → Product`, optional `badge` up to 60 chars), `updatedBy → User`; timestamps |

The reusable address subdocument stores region/city, detailed address, optional coordinates and default flag. Order item and delivery snapshots are embedded (not live references to their source product/address fields).

## Relationships

```mermaid
erDiagram
  USER ||--o| STORE : owns
  USER ||--o| WALLET : has
  USER ||--o| CART : owns
  STORE ||--o{ PRODUCT : lists
  CATEGORY ||--o{ PRODUCT : categorizes
  PRODUCT ||--o{ VARIANT : offers
  USER ||--o{ ORDERGROUP : places
  ORDERGROUP ||--|{ ORDER : groups
  USER ||--o{ REVIEW : writes
  PRODUCT ||--o{ REVIEW : receives
  ORDER ||--o{ REVIEW : authorizes
  STORE ||--o{ ORDER : fulfills
  ORDER ||--o{ DELIVERYTASK_ITEM : routed_by
  DELIVERYTASK ||--|{ DELIVERYTASK_ITEM : contains
  USER ||--o{ TRANSACTION : ledger_owner
  WALLET ||--o{ TRANSACTION : records
  STORE ||--o{ TRANSACTION : records
```

`DELIVERYTASK_ITEM` is an embedded item, not an independent collection. A delivery plan and its legs are embedded in each Order; a task item points to an Order and a leg subdocument id.
Hub's `address.region` is a string field rather than a declared Mongoose reference to Region.

## Integrity invariants to preserve

- Cart revisions use compare-and-set writes; checkout verifies the submitted revision and expected subtotal before consuming it.
- Checkout rechecks approved/active product, variant, store, seller and category state. General marketplace variants require sufficient stock and are conditionally decremented in the order transaction; restaurant variants have no stock or reservation requirement.
- A Store is unique per owner. Public/checkout visibility requires active and approved Store plus an active owner.
- Product and Variant soft-delete/status/approval are separate; public availability requires each necessary entity to pass its filters.
- A multi-store checkout has one OrderGroup and one Order per store, and delivery fees/payment belong to the group.
- Reviews are unique per Product and User. Review writes and cached Product rating updates share a MongoDB transaction; the deployed database must support transactions. Existing plural `ratingsAverage`/`ratingsQuantity` Product fields are not synchronized with the new singular review counters.
- Delivery plans snapshot route/location facts. Task creation validates plan, next ready leg, locations, and absence of conflicting active tasks.
- Wallet mutations must preserve nonnegative balances and matching ledger records. Do not derive wallet balance from transaction history except where the driver balance service explicitly does so.
- Store `pending` tracks net pre-settlement earnings; `available` tracks settled net. Store earning, commission and reversal transactions must match these movements.
- Financial and delivery transactions commonly rely on MongoDB transactions. Preserve the session parameter end-to-end.

## Evidence caveats

- `OrderGroup.walletTransactionId` refers to model name `WalletTransaction`, while the registered model is `Transaction`; repository search found no use of this field outside the schema.
- `Wallet` declares `totalBalance` as a virtual, while its `pre('save')` hook assigns an undeclared `balance` field. The model does not declare a stored `balance`.
- Collection names and live database indexes were not inspected; schema index declarations may require deployment-time index creation.
