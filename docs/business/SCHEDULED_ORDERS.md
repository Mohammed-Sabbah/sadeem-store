# Scheduled restaurant orders

## Checkout and API

[Checkout](../../frontend/app/checkout/page.tsx) shows the [Arabic timing picker](../../frontend/features/checkout/components/OrderTimingPicker.tsx) for a single restaurant. Switching back to immediate clears the selection, as does changing restaurants or leaving a restaurant cart. The time marks when delivery coordination may begin. Arrival can be later.

The following are JSON fragments for both `POST /api/orders/calculate-total` and `POST /api/orders/`. Keep existing required fields and the checkout idempotency key. The sample scheduled time assumes submission at 2026-12-28T12:00:00Z with the restaurant open at both instants.

```json
{ "orderTiming": "immediate", "scheduledAt": null }
```

```json
{ "orderTiming": "scheduled", "scheduledAt": "2026-12-29T15:00:00.000Z" }
```

[Request schemas](../../backend/schemas/orderSchema.js) and [timing validation](../../backend/utils/orderTiming.js) reject unsupported modes, contradictory fields, invalid calendar dates and timestamps without an explicit zone. Supply an ISO timestamp including seconds with Z or a numeric offset and up to three fractional digits. Omitting both fields means immediate. The [order service](../../backend/services/order.service.js) checks the store from each variant's product, forbids mixed baskets and multiple restaurants, and validates both quote and submission before payment. The allowed interval is strictly after server submission and at most 172800000 milliseconds later. It includes exactly 48 hours.

[Current opening checks](../../backend/utils/storeHours.js) still apply, including a temporary pause, as do store and seller approval, availability and product checks. The selected instant must also be inside the daily opening interval, including the opening minute and excluding the closing minute. Overnight intervals are supported. Separate weekdays, holidays and temporary closure calendars are absent from the [store model](../../backend/models/Store.js). [Gaza wall times](../../frontend/features/orders/orderTiming.ts) are converted using IANA Asia/Gaza. A nonexistent minute is rejected. For an ambiguous minute the picker chooses the first future occurrence. UTC storage and elapsed-hour checks are independent of device and host timezones.

Example quote response for a meal priced at 20 ILS with a calculated delivery fee of 5 ILS and no coupon.

```json
{ "totals": { "subtotal": 20, "deliveryFee": 5, "totalAmount": 25, "orderTiming": "scheduled", "scheduledAt": "2026-12-29T15:00:00.000Z" } }
```

[Order reads](../../backend/controllers/order.controller.js) include the fields under each child's `orderGroup` for customer, seller and admin. A creation result uses `order.createdOrderGroup` when available. A Jawwal Pay attempt uses `order.jawwalPayment.checkoutPayload`, then `payment.checkoutPayload` on confirmation and query. Example detail response excerpt follows.

```json
{ "order": { "status": "preparing", "orderGroup": { "orderTiming": "scheduled", "scheduledAt": "2026-12-29T15:00:00.000Z" } } }
```

## Persistence and payment

[OrderGroup](../../backend/models/OrderGroup.model.js) owns the immutable mode and Date. Defaults are immediate and null. Historical records need no migration. There is no child copy or rescheduling route. The partial index on `scheduledAt` covers only `pendingRestaurantDispatch: true` for the due scan. Check that index when automatic index creation is disabled. Deploy matching backend and maintenance code before enabling the picker. Older settlement code can discard timing.

[Checkout](../../backend/services/order.service.js) includes the normalized scheduled instant in the idempotency payload. Legacy and explicit immediate requests retain the same hash. Replays return the saved result before evaluating a new time window. Wallet charging, inventory, coupon usage, pending store earnings and notifications share their original transaction. Restaurants remain stockless.

[Jawwal Pay](../../backend/services/jawwalPayPayment.service.js) remains order-only. Validated timing travels in the trusted [payment snapshot](../../backend/models/JawwalPayment.model.js). OTP confirmation, provider queries and reconciliation share settlement. The creation transaction after verified capture uses the original instant even if it has passed. It checks the basket, restaurant classification, coupon reservation and paid amount. It preserves the existing exemption from current pause and hours checks. A permanent fulfillment conflict follows the existing store-credit recovery path. Retryable failures remain recoverable. No new webhook or charge is involved.

The [existing cancellation rules](ORDER_DELIVERY_LIFECYCLE.md#cancellationrefund-effects) still apply. A pending restaurant order can be rejected by its seller. Admins can also cancel preparing or ready restaurant orders under the existing delivery guards. Wallet refunds restore eligible allocations. Jawwal Pay refunds credit `storeCreditBalance`. See [financial rules](FINANCIAL_RULES.md) and [coupon settlement](COUPONS.md). No financial event waits for the appointment.

## Visibility and dispatch

[Seller alerts](../../backend/services/notification.service.js) use the existing per-order event and optional [Web Push](../../backend/services/push.service.js). [SMS](../../backend/services/orderSms.service.js) lists quantities and product titles for each seller's own store. The admin SMS starts with the order type and includes the scheduled date and time in Gaza as DD/MM HH:mm (24-hour clock). Store names take priority over buyer and product details within the 70 UTF-16 unit limit. Sellers retain the full timing text. Successful creation queues these at once. No reminder or new notification channel is added.

[Seller acceptance and readiness](../../backend/services/order.service.js) still require paid pending → preparing → ready. [Task creation](../../backend/services/deliveryTask.service.js) reads group timing inside the transaction for both automatic and admin paths, including bulk creation, initial driver assignment and failed-task retry. Assignment of an existing task creates no task. Existing payment, leg, status, compatibility, active-task and verification checks remain. At exactly the appointment the time gate opens. Invalid scheduled metadata blocks creation with HTTP 409 and `INVALID_ORDER_SCHEDULE`. An early manual request returns HTTP 409.

```json
{ "status": "fail", "code": "SCHEDULED_ORDER_NOT_DUE", "msg": "لا يمكن إنشاء مهمة توصيل قبل الموعد المحدد للطلب", "details": { "scheduledAt": "2026-12-29T15:00:00.000Z" } }
```

An early ready transition records `pendingRestaurantDispatch` in the same transaction. [Node startup and maintenance](../../backend/index.js) call `dispatchDueRestaurantOrders` after payment maintenance, up to 100 groups per pass, oldest due first. The existing interval is `JAWWAL_PAY_MAINTENANCE_INTERVAL_MS` (default 120000). Automatic creation may lag by a cycle plus processing or backlog. The [HTTP function](../../backend/netlify/functions/api.js) does not start this timer. With functions-only hosting or a disabled timer, include the same method in the existing maintenance runner. Production configuration is UNKNOWN. Manual creation remains available from the due instant. Monitor scheduled delivery errors and overdue pending groups.

Automatic and manual creation both write the scheduled group version and clear the marker in the task transaction. A concurrent retry sees the winning task. The [unique active leg index](../../backend/models/delivery.model.js) still applies. Cancelling an existing task does not rearm automatic dispatch. Cancelling the group removes it from eligible work.

The [delivery board](../../backend/services/deliveryBoard.service.js) shows early-ready orders with `canSelect: false` and a reason. Waiting starts at the later of readiness and the appointment. [Admin overview](../../backend/services/adminOverview.service.js) excludes future orders from the dispatch queue. [Board UI](../../frontend/app/admin/delivery/page.tsx) refreshes at the nearest upcoming time in addition to existing revalidation. Creation dates still drive merchant unread counts and history. No order-age cancellation or acceptance deadline was found.

## Verification

From the repository root on Node 22.14, run the following commands.

```powershell
node --test backend/tests/orderTiming.test.js
node --experimental-strip-types --test frontend/features/orders/orderTiming.test.mjs frontend/features/orders/jawwalPayRecovery.test.mjs frontend/features/pwa/serviceWorker.test.mjs
```

Use the [isolated replica set instructions](COUPONS.md#verification) with `TEST_COUPONS=1` for the [integration suite](../../backend/tests/couponIntegration.test.js). It uses mocked provider calls, temporary data and a controlled clock to test early readiness, due dispatch, concurrent attempts, cancellations, delayed settlement and completed delivery. Do not use production credentials or data.
