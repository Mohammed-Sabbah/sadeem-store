# Order and Delivery Lifecycle

[Checkout](../../frontend/app/checkout/page.tsx) collects optional notes per store. The [order service](../../backend/services/order.service.js) includes nonempty notes in checkout idempotency and binds them to resolved store IDs. Wallet checkout writes each note to its child order. Jawwal Pay retains the mapping in the existing [payment](../../backend/models/JawwalPayment.model.js) checkout payload until settlement uses the same child creation path. Notes are displayed as [read-only text](../../frontend/features/orders/components/CustomerOrderNote.tsx) in customer, merchant and admin order details.

Primary implementation: [`order.service.js`](../../backend/services/order.service.js), [`utils/deliveryPlan.js`](../../backend/utils/deliveryPlan.js), [`deliveryTask.service.js`](../../backend/services/deliveryTask.service.js), [`deliveryTask.orderProgression.service.js`](../../backend/services/deliveryTask.orderProgression.service.js), [`deliveryTask.plan.js`](../../backend/services/deliveryTask.plan.js).

## Checkout

[Scheduled restaurant checkout](SCHEDULED_ORDERS.md) adds an optional delivery start time. The ordinary lifecycle, financial events and cancellation rules apply from creation.

[Coupon checkout](COUPONS.md#checkout-and-refunds) reserves one snapshot in the wallet checkout or Jawwal initiation transaction. The final group carries gross product subtotal, remaining discount, delivery and net payable amount. Completion requires paid evidence before confirming the usage and fixed reward. Cancellation keeps the original product shares on remaining lines and clamps a delivery discount to the remaining gross delivery fee. See [group progression](../../backend/services/deliveryTask.orderProgression.service.js).

On mobile, the [cart](../../frontend/app/cart/page.tsx) and [checkout](../../frontend/app/checkout/page.tsx) hide their floating action while the [inline summary action intersects the viewport](../../frontend/features/cart/useSummaryAction.ts). Checkout retains access to the bill details from the summary. Both confirmation buttons use the same submission guard.

1. Check that the destination region exists. The [order service](../../backend/services/order.service.js) uses a [region lookup](../../backend/services/region.service.js) that includes inactive regions. Seller signup and address editing separately require an active region. Load every submitted Variant, Product and applicable active Category and require active, approved, nondeleted products and variants. General marketplace variants also require sufficient stock. Restaurant variants do not use inventory. Prices and item snapshots come from server data.
2. Group items by Store and require each Store and seller active/approved/not deleted. Calculate the backend fee.
3. Build a plan per Store: local-only uses one ready `LOCAL_DELIVERY` leg; external delivery uses ready `COLLECTING`, then zero or more pending `HUB_TRANSFER`, then pending `FINAL_DELIVERY`. Final collection prefers an active Hub in the customer region; if none exists, the checkout service falls back to the nearest active Hub on the regional route. Routing order is `gaza → central → khan_younis → rafah`; the current static list does not include north.
4. Wallet checkout creates the OrderGroup and child Orders, pending Store earnings, inventory deduction for general marketplace products, and cart consumption in one MongoDB transaction. Jawwal Pay reserves `reservedStock` only for general marketplace products; verified `paid` status invokes `finalizeJawwalPaidOrder` inside `settlePaidPayment`, verifies `prepared.totalAmount` matches `payment.amount`, skips store pause/restaurant-hours checks for the already-captured payment, converts general-product reservations to stock deductions (or decrements stock directly if already released on expiry), and consumes any matching remaining cart items without failing if the cart changed during OTP entry. If `finalizeJawwalPaidOrder` encounters a non-retryable business conflict (`400`/`404`/`409` such as depleted stock or price change), `settlePaidPayment` automatically refunds `payment.amount` to the customer's `storeCreditBalance`, releases any remaining reservation, and marks the payment `failed` (`settlement_unfulfillable`). `backend/index.js` schedules periodic `recoverPaidPendingPayments`, `reconcileUnknownPayments`, and `releaseExpiredJawwalReservations` runs.
5. For each child Order, create a `STORE_NEW_ORDER` notification addressed to that Store's active seller owner in the same checkout transaction. The notification key is `STORE_NEW_ORDER:<Order ID>`, so rollback or retry cannot leave a partial notification set.

```mermaid
stateDiagram-v2
  [*] --> PENDING
  PENDING --> COLLECTING: start COLLECTING task
  COLLECTING --> COLLECTED: collection succeeds
  PENDING --> IN_DELIVERY: start local task
  COLLECTED --> IN_DELIVERY: start transfer/final task
  IN_DELIVERY --> IN_DELIVERY: intermediate leg completes
  IN_DELIVERY --> DELIVERED: all legs complete
  PENDING --> CANCELLED: allowed OrderGroup/item cancellation
  COLLECTING --> CANCELLED: all items cancelled under allowed conditions
```

Order statuses are persisted lowercase. Each delivery plan leg separately uses `PENDING`, `READY`, `IN_PROGRESS`, `COMPLETED`, `CANCELLED`. Task statuses are `pending`, `assigned`, `inprogress`, `completed`, `failed`, `cancelled`; task item outcomes are `pending`, `succeeded`, `failed`, `cancelled`.

## New order SMS

[Order persistence](../../backend/services/order.service.js) queues [SMS jobs](../../backend/services/orderSms.service.js) in the checkout transaction when a wallet purchase or verified Jawwal Pay settlement creates orders. Each store owner gets only that store's items, one line per product with its quantity and title. The designated admin receives one message per OrderGroup capped at 70 UTF-16 code units. It starts with the order timing and identifies the store. Multiple stores retain grouped items when they fit. The formatter reduces product details first, then uses the buyer's first name, drops the buyer label and omits the buyer if necessary before shortening store names. The dispatcher resolves the admin destination from `ORDER_ADMIN_PHONE` independently of user accounts. The delivery recipient may be a different person. SMS scheduling is independent of Web Push. Existing-group settlement, status changes and replays create no additional SMS jobs.

## Customer and driver alerts

With Web Push configured, the [notification service](../../backend/services/notification.service.js) records each customer event once per type and child Order ID within the caller’s transaction. [Wallet checkout and finalized paid orders](../../backend/services/order.service.js) record `ORDER_CONFIRMED`. The [existing-group Jawwal Pay path](../../backend/services/jawwalPayPayment.service.js) checks for a non-cancelled group and a paid pending child. Starting a payment alone sends no confirmation.

Restaurant preparation triggers `ORDER_PREPARING`. [Starting local, restaurant-direct or final delivery](../../backend/services/deliveryTask.service.js) triggers `ORDER_OUT_FOR_DELIVERY`. Collection and hub transfers are excluded. [Successful completion of all legs](../../backend/services/deliveryTask.orderProgression.service.js) triggers `ORDER_DELIVERED`. Cancelling a child order, including cancellation of its last active item, triggers `ORDER_CANCELLED`.

Cancelling an assigned task records `DELIVERY_TASK_CANCELLED` once per task for its driver, including [earnings recalculation](../../backend/services/deliveryTask.earnings.service.js) when all items are cancelled. Driver inbox events remain available without push. The [dispatcher](../../backend/services/push.service.js) checks the current driver, assignment event and task status before sending an assignment.

## Task lifecycle and guards

- Admin `POST /api/delivery` accepts Order IDs; service chooses exactly one READY leg per Order and rejects incompatible legs or duplicate pending task items. For local delivery, task must cover every active undelivered Order in each included OrderGroup. External final delivery must also include every active undelivered Order.
- Admin `PATCH /:id/assign` requires an active driver. Assigned driver starts via `PATCH /:id/start`; start advances the leg and Order state.
- A real assignment or reassignment to a different driver creates a `DELIVERY_TASK_ASSIGNED` notification in the same delivery MongoDB transaction. Repeating the same driver assignment creates no notification. Each assignment event receives a unique `assignmentEventId`, and the notification `eventKey` is `DELIVERY_TASK_ASSIGNED:<assignmentEventId>`.
- Local delivery requires pickup confirmation before completion. Collection and hub-transfer completion require a task code (marked used once no pending items remain on the task and at least one item succeeded). Final delivery uses an OrderGroup-specific code. Verification secrets are hidden at rest/read and are not serialized to driver task responses; driver task read responses (`getDeliveryTasks` / `getDeliveryTask`) are enriched via `enrichDriverTasks` with `orderNumber`, `orderGroupId`, active (non-cancelled) `orderItems` with parsed `variantDetails`, customer contact (`deliveryRecipientName` with fallback to `userId.name`, and `deliveryPhone` with fallback to `userId.phoneNumber`), and store/hub details.
- Successful item completion marks leg complete, updates Order (and then OrderGroup) status, makes next leg ready, and records the item's driver earning. For `FINAL_DELIVERY` and `RESTAURANT_DIRECT`, `completeDeliveryTask` filters `targetTaskItems` to `pending` items so partial completions across multiple calls are not blocked by already-delivered sibling Orders. For external plans, final legs stay gated until all active Orders have reached the same final collection Hub (`WAIT_ALL`). `syncOrderGroupStatus` (`getOrderGroupStatus`) computes `OrderGroup.status` from remaining active (non-cancelled) Orders—reaching `DELIVERED` once all active Orders are delivered, keeping `COLLECTING` / `IN_DELIVERY` when partial progress has occurred, and using `PARTIALLY_CANCELLED` only when at least one Order is cancelled while all remaining active Orders are still `PENDING`.
- Failed outcomes return the leg to READY and reset the relevant Order status (`COLLECTING`/`LOCAL_DELIVERY` to `pending`, `HUB_TRANSFER`/`FINAL_DELIVERY` to `collected`, `RESTAURANT_DIRECT` to `ready`); task becomes failed when no items remain pending and at least one failed. Admin retry (`retryFailedDeliveryTask`) creates another task for remaining non-cancelled failed Orders.
- Admin cancellation is allowed only before task items have terminal outcomes (and is blocked on `LOCAL_DELIVERY` tasks once any item has `pickedUpAt` set); started task legs/statuses are reset.
- Local and collecting unavailable-item cancellation paths are guarded separately. Cancellation after completed delivery work is rejected. For `LOCAL_DELIVERY`, cancellation (`cancelOrder` or `cancelOrderItem`) is also blocked once any local task records `pickedUpAt`—even if a delivery attempt subsequently failed or was cancelled and reset `Order.status` to `pending`. Whole-group cancellation is allowed while group is `pending` or `partially_cancelled`, all remaining active Orders are `pending` with no completed legs, none overlap a shared active task, and none have `pickedUpAt` set; Admins may also cancel single-restaurant `OrderGroup`s in `preparing` or `ready` before any delivery task starts.
- Unreferenced `unknown` Jawwal Pay attempts (where `createPayment` timed out or hit transient network/`5xx` errors before receiving `paymentReference`) remain re-claimable via `initiateCheckoutPayment` and `reconcileUnknownPayments` using the same `providerIdempotencyKey`, `releaseExpiredJawwalReservations` skips actively confirming payments and leaves cancel-failed attempts in `unknown` instead of prematurely marking them `failed`, and customers may cancel `otp_rejected` payments via `cancelCheckoutPayment`.
- `createOrder` enforces `cartRevision` before creating a `JawwalPayment` (while `finalizeJawwalPaidOrder` keeps `ignoreRevisionMismatch: true` after payment capture), and `refundUnfulfillablePaidPayment` records a `WALLET_REFUND_CREDITED` notification for the customer.
- `calculateOrderTotals` (and `POST /api/orders/calculate-total`) rejects general-store regions outside `DELIVERY_REGION_ORDER`, and `checkout/page.tsx` requires map coordinates for every restaurant order.

## Delivery fee and earnings

[Delivery pricing](../../backend/services/delivery.service.js) uses the restaurant rate and distance limit for all restaurant destinations, including Al-Nuseirat. General stores use the farthest store distance plus additional store fees. Only [eligible codes](COUPONS.md) grant delivery discounts. Base fees are clamped by `MIN_FEE` / `MAX_FEE` and rounded to the nearest whole currency unit (half values round up). The fee is stored once on OrderGroup, not charged per child Order; see [financial rules](FINANCIAL_RULES.md) for allocation to driver tasks.

## Cancellation/refund effects

Item/group cancellation may change OrderGroup subtotal, delivery fee, total and status; restore stock for general marketplace items only; alter pending or processed Store earnings; refund the customer wallet; cancel or update associated task items; and recalculate driver earning allocations. Keep these operations in their existing transaction scope.

After item cancellation, delivery fees are recalculated only for remaining active Store orders when no remaining sibling active Order in the `OrderGroup` has already completed a delivery leg (otherwise `deliveryFee` is preserved so previously approved `DRIVER_EARNING` allocations remain consistent with the 70%/30% split). Checkout store points and persisted populated Store addresses are both accepted, so a restaurant or general Store's address format does not change cancellation behavior.

## Return and exchange workflow

Implemented in [`returnRequest.service.js`](../../backend/services/returnRequest.service.js), [`returnRequest.controller.js`](../../backend/controllers/returnRequest.controller.js), [`returnRequest.route.js`](../../backend/routes/returnRequest.route.js) (`/api/returns`), [`storeBalance.service.js`](../../backend/services/storeBalance.service.js), and [`frontend/features/returns/`](../../frontend/features/returns/types/return.types.ts):

- **Eligibility & 24h Customer Contact**: Only `DELIVERED` orders from `general` stores within `PlatformSetting.returnWindowHours` (default `24` hours) when `returnsEnabled` is `true` qualify; `restaurant` orders remain excluded from returns, exchanges, and post-delivery compensation. Within that window on `/orders`, customers open a pre-filled WhatsApp message directly to platform Admin (`getAdminWhatsAppHref` + `buildReturnWhatsAppMessage`). After resolution, customers view settled records at [`/account/returns`](../../frontend/app/account/returns/page.tsx).
- **36h Merchant Hold & Manual Freeze**: General-store order net earnings remain in `Store.balance.pending` until `earningReleaseAt` (`deliveredAt + PlatformSetting.earningHoldHours`, default `36` hours). Admin can manually freeze/unfreeze an order's release (`POST /api/returns/admin/orders/:orderId/hold`) while coordinating via WhatsApp.
- **Admin Settlement Workbench**: Admin looks up delivered general orders (`GET /api/returns/admin/order-lookup`) and executes atomic idempotent settlements (`POST /api/returns/admin/settle`) across three modes: `exchange` (variant swap + stock adjustment), `return` (optional `restoreStock` boolean: healthy restock vs damaged write-off), and `compensation` (direct partial wallet credit without item return), recording `faultParty` (`merchant` | `customer` | `platform`), `liabilityParty` (`merchant` | `platform`), optional pickup driver assignment, and official audit notes visible to customer and merchant.
- **Delivery fee, liability & debt offset**:
  - `faultParty = 'merchant'`: Customer pays `0` delivery deduction; Sadeem waives its `30%` delivery share; merchant pays the driver's `70%` share (`RETURN_DELIVERY_CHARGE`), deducting from `available` (or recording shortfall in `Store.balance.debt`).
  - `faultParty = 'customer'`: Customer bears `100%` of delivery fee (deducted from refund or wallet).
  - `faultParty = 'platform'`: Customer pays `0`; Sadeem covers driver's `70%` share without charging the merchant.
  - Direct compensations debit either merchant (`STORE_COMPENSATION_CHARGE`, spilling shortfalls to `Store.balance.debt`) or platform (`liabilityParty: 'platform'`) while crediting customer `storeCredit` or `withdrawable` wallet within the same MongoDB transaction.

## Nonexistent workflows / unknowns

No third-party carrier integration, ETA tracking service or background retry worker was found. The frontend tracking page contains display data, not proof of live tracking integration.

Restaurant Orders use the existing seller lifecycle endpoints and shared `updateRestaurantOrderStatus` service: `PENDING → PREPARING` on accept, then `PREPARING → READY`. READY creates the existing restaurant direct-delivery task in the same transaction for immediate and due orders. [Early readiness](SCHEDULED_ORDERS.md) records a pending dispatch on the group for the existing maintenance cycle. Admins may invoke these same transitions; the service still requires a paid restaurant Order and valid prior status. The admin order list is `/api/orders/admin`; it includes restaurant/customer references, order-item snapshots, OrderGroup totals, delivery data, and status counts.
