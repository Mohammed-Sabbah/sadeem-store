# Sadeem Marketplace - Comprehensive Order Module Audit

## Scope and evidence

This is an investigation-only audit. No application code, database, or test data was modified.

Source of truth for this report:

- Repository implementation under `backend/`
- Frontend checkout integration under `frontend/app/checkout/page.tsx` and `frontend/features/orders/services/order.service.ts`
- Existing project documentation under `docs/`
- Test inventory, including the absence of backend test files

The audit does not treat documentation or frontend UI as proof of backend behavior. Where source and documentation differ, the source is recorded as implemented behavior.

---

## Section A: Executive Summary

The Order Module has substantial transaction and state-management logic, but the central checkout workflow is not presently callable through the existing implementation:

1. `placeOrder` does not pass cart ownership/revision/subtotal fields from the controller to the service.
2. `order.service.js` calls `assertOwner` without importing it.
3. `order.service.js` calls `consumeCart` without importing it.

Any checkout request reaching the service is therefore blocked by one of these runtime/validation defects. No order can be created through the current controller/service path.

The highest additional confirmed risks are:

- Cancellation of a local order while it is `in_delivery` can be allowed by the item-cancellation state check but then fail or be blocked by an overly narrow `OrderGroup` status filter.
- A processed-store refund can attempt to create a `PLATFORM_COMMISSION_REFUND` transaction with a zero amount, violating the transaction model's positive amount constraint.
- Search/filter/sorting contracts expose `orderNumber` and `totalAmount`, but neither is backed by the current `Order` model.
- The wallet, store-ledger, stock, delivery, and cart operations are generally placed inside MongoDB sessions, but checkout's undefined helper calls prevent those operations from completing.

Overall, the module should be treated as partially implemented and not production-ready for checkout/cancellation until these confirmed defects are corrected and covered by integration tests.

---

## Section B: Module Architecture

### Execution architecture

```mermaid
flowchart LR
  A[Cart API] --> B[Cart Service]
  B --> C[Cart Model]
  D[Checkout API] --> E[Order Controller]
  E --> F[Order Service]
  F --> G[Variant/Product/Store/Category]
  F --> H[Wallet/Transaction]
  F --> I[Delivery Plan]
  F --> J[OrderGroup/Order]
  F --> K[Store Ledger]
  F --> L[Cart Consume]
  J --> M[Delivery Task Service]
  M --> N[Order Leg/Group Status]
  M --> O[Store Settlement]
  M --> P[Driver Earnings]
```

### Checkout flow, as implemented

1. Checkout route validates authentication, role, body fields, address, items, and payment method.
2. `order.controller.placeOrder` should pass user/items/address/phone/payment and cart protection fields.
3. `order.service.createOrder` validates cart owner, calculates server-side item prices, groups items by store, validates store/seller/region, calculates delivery fee, and creates a delivery plan.
4. It creates an `OrderGroup`, processes wallet payment, creates store suborders and pending store earnings, updates the group order list, decrements stock, and consumes the cart.
5. All mutations are intended to execute inside `mongoose.startSession()` / `session.withTransaction()`.

The checkout flow is inconsistent with that implementation:

- The frontend sends `ownerId`, `cartRevision`, and `expectedSubtotal`.
- The route schema requires those fields.
- The controller drops all three fields.
- The service also references unimported helpers.

### Cart flow

- Cart is unique per `userId`.
- It stores variant IDs, quantities, price/known-price/title snapshots, and a revision.
- Mutations require `ownerId` and revision compare-and-set.
- Revision is incremented on successful mutation.
- Checkout expects a revision and compares it during cart consumption.
- Stock and cart changes use the order transaction.

### Order relationships

```mermaid
erDiagram
  USER ||--o{ ORDERGROUP : places
  ORDERGROUP ||--|{ ORDER : contains
  STORE ||--o{ ORDER : fulfills
  USER ||--o| CART : owns
  VARIANT ||--o{ ORDERITEM : snapshots
  ORDER ||--o{ DELIVERYLEG : has
  DELIVERYTASK ||--o{ DELIVERYTASKITEM : contains
  ORDERGROUP ||--o{ TRANSACTION : purchase_ref
```

An `OrderGroup` can contain one `Order` per store. Each order embeds item snapshots and a delivery-plan snapshot. DeliveryTask items reference an order and a plan-leg ID.

### Actual order state machine

```mermaid
stateDiagram-v2
  [*] --> pending

  pending --> collecting: collection task starts
  collecting --> collected: collecting task completes
  pending --> in_delivery: local task starts
  collected --> in_delivery: hub/final task starts
  in_delivery --> in_delivery: intermediate legs complete
  in_delivery --> delivered: all legs complete

  pending --> cancelled: item/group cancellation
  collecting --> cancelled: allowed item cancellation
  in_delivery --> cancelled: local cancellation before pickup
  collected --> cancelled: item cancellation is not implemented as an allowed state
```

Actual delivery-leg states:

- Leg: `PENDING`, `READY`, `IN_PROGRESS`, `COMPLETED`, `CANCELLED`
- Task: `pending`, `assigned`, `inprogress`, `completed`, `failed`, `cancelled`
- Task item: `pending`, `succeeded`, `failed`, `cancelled`
- Item: `active`, `inActive`

The `OrderGroup` derives partially from child order states and also includes `partially_cancelled`.

---

## Section C: File and Function Inventory

### Core order and cart files

| File | Responsibility |
|---|---|
| `backend/routes/order.route.js` | Mounts order routes and role middleware. |
| `backend/controllers/order.controller.js` | HTTP-to-service parameter mapping and responses. |
| `backend/schemas/orderSchema.js` | Checkout, list, ID, and item-cancellation validation. |
| `backend/services/order.service.js` | Checkout, totals, order listing, item/group cancellation, stock and cart integration. |
| `backend/models/order.model.js` | Order, item snapshot, delivery plan, status and financial snapshot. |
| `backend/models/OrderGroup.model.js` | Multi-store order group, payment and aggregate totals. |
| `backend/services/cart.service.js` | Cart retrieval, revisions, mutations, and consumption. |
| `backend/models/Cart.js` | Cart persistence shape and revision. |
| `backend/routes/cart.route.js` | Cart route mounting. |
| `backend/schemas/cartSchema.js` | Cart mutation/import validation. |

Important order functions:

- `validateOrderItems`: server-side variant/product/category/stock/price validation.
- `divideByStore`: groups and validates store/seller/region state.
- `calculateOrderTotals`: server subtotal and delivery fee calculation.
- `createOrder`: intended checkout transaction.
- `cancelOrderItem`: seller/driver item and partial-order cancellation.
- `cancelOrder`: customer/admin whole-OrderGroup cancellation.
- `listOrders` / `listOrder`: scoped order reads.

### Delivery integration

| File | Responsibility |
|---|---|
| `backend/utils/deliveryPlan.js` | Builds local/external delivery legs. |
| `backend/services/delivery.service.js` | Delivery fee calculation and driver payout support. |
| `backend/services/deliveryTask.service.js` | Delivery task creation, assignment, start, completion, cancellation, and order-cancellation coordination. |
| `backend/services/deliveryTask.orderProgression.service.js` | Leg/Order/OrderGroup progression and WAIT_ALL behavior. |
| `backend/services/deliveryTask.plan.js` | Task-plan validation and location snapshots. |
| `backend/services/deliveryTask.earnings.service.js` | Driver earning calculation/recalculation. |
| `backend/models/delivery.model.js` | DeliveryTask persistence and active-task uniqueness indexes. |
| `backend/routes/delivery.route.js` | Delivery and unavailable-item routes. |
| `backend/schemas/deliverySchema.js` | Delivery task request validation. |

### Financial and catalog integration

| File | Responsibility |
|---|---|
| `backend/services/walletService.js` | Wallet purchase deductions and wallet refunds. |
| `backend/services/storeBalance.service.js` | Pending/available Store balance and settlement/reversal logic. |
| `backend/services/transaction.service.js` | Transaction normalization and transaction history. |
| `backend/models/Transaction.model.js` | Ledger, immutable financial fields and idempotency key. |
| `backend/models/Wallet.js` | Customer balance model. |
| `backend/services/platformCommission.service.js` | Commission lookup and store commission calculation. |
| `backend/models/Variant.js` | Variant stock/price/product reference. |
| `backend/models/Product.js` | Product/store/category/visibility state. |
| `backend/models/Store.js` | Store status, ownership, region and balance. |

---

## Section D: Confirmed Issues

### ORD-001 - Checkout cannot execute through the controller/service path

- **Severity:** CRITICAL
- **Category:** Checkout / runtime integration
- **Description:** The frontend sends cart-protection fields, but `placeOrder` drops them before calling `createOrder`. Separately, `createOrder` calls two identifiers that are neither defined nor imported.
- **Root cause:** Parameter-contract drift and missing imports in `order.service.js`.
- **Affected files/functions:**
  - `backend/controllers/order.controller.js:placeOrder`
  - `backend/services/order.service.js:createOrder`
  - `backend/schemas/orderSchema.js:validateCreateOrder`
- **Evidence:**
  - The route schema requires `ownerId`, `cartRevision`, and `expectedSubtotal`.
  - The controller passes only `userId`, `items`, `deliveryAddress`, `deliveryPhone`, and `paymentMethod`.
  - `createOrder` calls `assertOwner(userId, ownerId)`, but no `assertOwner` import or local definition exists.
  - `createOrder` calls `consumeCart(...)`, but no `consumeCart` import or local definition exists.
  - Both helpers exist in `backend/services/cart.service.js`, which exports them.
- **Reproduction:**
  1. POST `/api/orders` with a valid body satisfying `validateCreateOrder`.
  2. Authentication and schema validation succeed.
  3. Controller invokes `createOrder` without the cart fields.
  4. `assertOwner` resolves to an undefined identifier and throws `ReferenceError`, or a corrected controller call would later reach the undefined `consumeCart` identifier.
- **Business impact:** Checkout is unusable; no valid order can be created. Failed responses may be perceived as payment or cart failures.
- **Related modules:** Cart, Wallet, Store, Inventory, Delivery, OrderGroup/Order.
- **Recommended correction direction:** Forward all validated fields in the controller and import/reuse `assertOwner` and `consumeCart` from the cart service, preserving the existing transaction/session.
- **Required regression tests:**
  - Valid wallet checkout for one store.
  - Valid multi-store checkout.
  - Cart owner mismatch.
  - Cart revision mismatch.
  - Insufficient stock.
  - Insufficient wallet.
  - Duplicate concurrent checkout with same revision.

### ORD-002 - Local in-delivery item cancellation can be blocked by the OrderGroup status filter

- **Severity:** HIGH
- **Category:** Cancellation / state synchronization
- **Description:** Seller item cancellation explicitly permits a local order in `in_delivery` before pickup. Later in the same transaction, the code reloads the `OrderGroup` only when its status is `pending`, `collecting`, or `partially_cancelled`. A local task start synchronizes the group to `in_delivery`, so this group state is outside the filter.
- **Root cause:** The item-cancellation implementation treats delivery state on the child `Order` as eligible but omits `in_delivery` on the parent `OrderGroup` lookup.
- **Affected files/functions:**
  - `backend/services/order.service.js:cancelOrderItem`
  - `backend/services/deliveryTask.orderProgression.service.js:syncOrderGroupStatus`
  - `backend/services/deliveryTask.service.js:startDeliveryTask`
- **Evidence:**
  - `cancelOrderItem` permits local `order.status === in_delivery` with local leg `IN_PROGRESS`.
  - It checks that pickup has not been confirmed.
  - The subsequent `OrderGroup.findOne` status list omits `in_delivery`.
  - Task start calls `syncOrderGroupStatus`, and active in-delivery orders produce `in_delivery` for the group.
- **Reproduction:**
  1. Place a local order.
  2. Assign/start a local delivery task; this sets order and group `in_delivery`.
  3. Confirm pickup has not occurred.
  4. Seller attempts to cancel an active item.
  5. The item and stock work can enter the transaction, but the parent lookup rejects an `in_delivery` group.
- **Business impact:** Cancellation that is explicitly admitted by the service can fail with `OrderGroup not found`, rollback is required by the transaction, and a supported cancellation scenario becomes inconsistent.
- **Related modules:** OrderGroup, DeliveryTask, Store ledger, Wallet refund.
- **Recommended correction direction:** Use the parent/child state contract as the source of truth and permit only states that match the already-validated in-delivery preconditions; do not use a narrow status allowlist that conflicts with the child delivery state.
- **Required regression tests:**
  - Partial item cancellation in local `in_delivery` before pickup.
  - Whole local order cancellation before pickup.
  - Rejection after pickup confirmation.
  - Rejection after successful delivery work.
  - Parent and child status assertions.

### ORD-003 - Processed-store refunds can create an invalid zero-value commission refund

- **Severity:** HIGH
- **Category:** Financial integrity
- **Description:** `reverseProcessedStoreEarning` always creates a `PLATFORM_COMMISSION_REFUND` transaction, even when the calculated commission refund rounds to zero.
- **Root cause:** The service does not guard zero commission before invoking the generic positive-amount transaction model.
- **Affected files/functions:**
  - `backend/services/storeBalance.service.js:reverseProcessedStoreEarning`
  - `backend/models/Transaction.model.js`
- **Evidence:**
  - Commission refund is calculated with `roundMoney(refundAmount * commissionPercentage / 100)`.
  - The code creates the commission refund transaction unconditionally.
  - `Transaction.amount` requires `min: 0.01`.
  - This occurs with a 0% commission or where a small refund rounds the commission to 0.00.
- **Reproduction:**
  1. An order has completed delivery and a store financial snapshot.
  2. Commission is 0% or the eligible refund is small enough that its commission rounds to zero.
  3. Item or whole-order cancellation calls `reverseProcessedStoreEarning`.
  4. Transaction creation rejects a 0.00 commission refund.
- **Business impact:** The full transaction rolls back, preventing item cancellation/refund and potentially leaving the UI and database state unchanged despite the intended action.
- **Related modules:** Store balance, Commission, Transaction ledger.
- **Recommended correction direction:** Create commission refund transactions only when the commission refund is greater than zero; still execute the corresponding net Store earning reversal.
- **Required regression tests:**
  - 0% commission processed-order cancellation.
  - 5% commission with a 0.01 eligible refund.
  - Partial processed-store item refund.
  - Whole processed-store order refund.

### ORD-004 - `orderNumber` is an API contract but no Order field exists

- **Severity:** MEDIUM
- **Category:** API / filtering
- **Description:** Order search and exact filtering accept and query `orderNumber`, but the `Order` model and creation paths do not define or populate such a field.
- **Root cause:** Search contract was implemented without adding the corresponding snapshot/identifier.
- **Affected files/functions:**
  - `backend/services/order.service.js:listOrders`
  - `backend/schemas/orderSchema.js:validateListOrders`
  - `backend/models/order.model.js`
- **Evidence:**
  - `listOrders` includes `{ orderNumber: searchRegex }` and exact `query.orderNumber`.
  - Repository search found no `orderNumber` model field or assignment.
- **Reproduction:**
  - Search or filter orders by `orderNumber`.
  - The Mongo query contains a field that no created Order record populates.
- **Business impact:** Search is ineffective and exact lookup is unreachable through the current persistence shape.
- **Related modules:** Order API and frontend order views.
- **Recommended correction direction:** Decide whether to add a persisted identifier or remove/delegate the unsupported contract.
- **Required regression tests:**
  - Search by product title still works.
  - Exact order number lookup if added.
  - Unsupported filter behavior if removed.

### ORD-005 - `totalAmount` sorting maps to the unallocated subtotal field

- **Severity:** MEDIUM
- **Category:** API / sorting
- **Description:** The list API advertises `totalAmount` sorting, but `listOrders` maps it to `subtotal`, and the `Order` model contains no group-level delivery fee.
- **Root cause:** The sort parameter was modeled for an aggregate total that is not stored on `Order`.
- **Affected files/functions:**
  - `backend/services/order.service.js:listOrders`
- **Evidence:**
  - `SORT_FIELDS` includes `totalAmount`.
  - `sortField = sortBy === "totalAmount" ? "subtotal" : sortBy`.
  - `Order` has `subtotal` and no `totalAmount`.
- **Reproduction:** Request `sortBy=totalAmount`, and observe sorting by order subtotal rather than order-group total.
- **Business impact:** Order lists sort by the wrong monetary value for multi-store and delivery-fee scenarios.
- **Related modules:** Order API, frontend sorting.
- **Recommended correction direction:** Persist/resolve the correct total or remove/rename the unsupported sort contract.
- **Required regression tests:**
  - Sort with equal suborders and different delivery fees.
  - Sort ascending/descending.

### ORD-006 - The OrderGroup payment reference uses a nonexistent model name

- **Severity:** LOW
- **Category:** Data model consistency
- **Description:** `OrderGroup.walletTransactionId` declares `ref: 'WalletTransaction'`, while the registered wallet ledger model is `Transaction`.
- **Root cause:** Stale or incorrect model reference.
- **Affected files/functions:**
  - `backend/models/OrderGroup.model.js`
- **Evidence:**
  - Repository search found no creation or population of `walletTransactionId`.
  - The actual purchase transaction uses `Transaction` and `referenceId = orderGroupId`.
- **Reproduction:** Attempt to populate `walletTransactionId`; Mongoose cannot resolve a registered `WalletTransaction` model.
- **Business impact:** A dormant field may silently produce an incorrect/empty population result and suggests two competing sources of truth for payment linkage.
- **Related modules:** Wallet, Transaction, OrderGroup.
- **Recommended correction direction:** Make the field consistent with `Transaction` or remove it if `Transaction.referenceId` is the authoritative link.
- **Required regression tests:**
  - Populate a purchase reference after checkout.
  - Verify only one payment-reference source is used.

---

## Section E: Potential Risks

### RISK-001 - MongoDB transaction availability

Checkout and cancellation use explicit `mongoose.startSession()` and `session.withTransaction()`; they do not use the fallback in `config/db.js`. Standalone MongoDB deployments may fail transactions rather than partially commit. Production topology is unknown.

### RISK-002 - Concurrent stock and cart updates

Stock decrements use conditional `stock: { $gte: quantity }`, and cart revision consumption uses an exact revision compare-and-set. These are strong protections, but concurrent checkout behavior is not covered by backend tests, and Mongo write-conflict behavior should be verified against the deployed topology.

### RISK-003 - Partial cancellation and delivery fee recalculation

Item cancellation recalculates Store and customer totals and redistributes remaining delivery fees. The current logic lacks backend regression coverage for one item, all items, external multi-store, and mixed delivery stages.

### RISK-004 - Store balances migrated from legacy numeric balances

`ensureStoreBalanceObject` converts legacy numeric balances, while the Store schema also normalizes numeric balances in `pre('init')`. Concurrent legacy migration and settlement behavior has no dedicated tests.

### RISK-005 - Jawwal Pay is advertised but not implemented

The enum/schema accept `jawwalpay`, but checkout returns 501. This is an implemented limitation rather than a payment-gateway risk until a provider is integrated.

### RISK-006 - Missing global order uniqueness for purchase/refund replay

Checkout has a cart revision check and stock condition, but wallet purchase lacks a dedicated checkout idempotency key. Retried HTTP operations may rely on cart revision and transaction rollback rather than an explicit purchase idempotency record.

---

## Section F: Business Rule Conflicts

| Area | Documentation | Implementation | Conflict |
|---|---|---|---|
| Checkout | `ORDER-01` describes one group/one order per Store and transactional cart/payment/stock updates. | Controller drops cart fields and service has missing imports. | The documented successful workflow is currently not callable. |
| Payment | `ORDER-02` treats wallet and Jawwal Pay as separate options; business rules mark Jawwal Pay partial. | Schema accepts Jawwal Pay; service explicitly returns 501. | The limitation is consistent, but the API advertises the enum to callers. |
| Local item cancellation | Lifecycle permits item cancellation in pending/in-delivery states before completed work/pickup. | The service admits local `in_delivery`, then parent lookup excludes `in_delivery`. | Implementation conflicts with itself. |
| Order number | API validation exposes `orderNumber`. | No model field or creation assignment exists. | Documentation/API contract cannot be satisfied. |
| Store commission | Financial rules document a 5% effective fallback and snapshot. | Platform service defaults to 5; model schema default is 10. | Live configuration is authoritative; stale model default is a conflict to avoid assuming. |
| Delivery routes | Docs describe fixed Gaza routes and active hubs. | Static `DELIVERY_REGION_ORDER` and plan route code control route availability. | North-region support is absent from the implementation and not a merely documented policy. |
| Payout settlement | Financial docs describe payout operations. | Payout logic exists but external/provider settlement is UNKNOWN. | Internal ledger updates must not be interpreted as provider settlement. |

---

## Section G: Cross-Module Impact

| Order operation | Affected module | Dependency | Potential impact |
|---|---|---|---|
| Checkout/total calculation | Cart | Revision and submitted item quantities | A stale or mismatched cart can abort or consume only part of the cart. |
| Checkout | Product/Variant | Server price, stock, active/approved status | Stale UI pricing is replaced by server state; stock/availability can abort checkout. |
| Checkout | Store | Active/approved/undeleted Store and seller | Invalid store or owner prevents order creation. |
| Checkout | Region/Hub | Active regions/hubs and route availability | External delivery can be rejected or have no final collection Hub. |
| Checkout | Wallet | Store credit first, withdrawable second | Insufficient/frozen wallet aborts order in the same transaction. |
| Checkout | Transaction ledger | Purchase transaction and allocations | Missing/partial financial writes could diverge without checkout transaction integrity. |
| Checkout | Store ledger | Pending gross earning | Store pending balance and gross earning transaction must move together. |
| Checkout | Delivery | Embedded plan legs | Invalid route snapshots can prevent order/task creation. |
| Item cancellation | Inventory | Variant stock restoration | Oversell or rollback can occur if stock restoration and order update diverge. |
| Item cancellation | Wallet | Partial/full refund allocation | Refund amount must remain within original purchase and prior refund totals. |
| Item cancellation | Store ledger | Pending reversal or processed earning refund | Balance, ledger, and order snapshot must remain synchronized. |
| Item cancellation | DeliveryTask | Task item cancellation and leg reset | Completed delivery work must remain protected. |
| Whole-group cancellation | Cart | Cart is not restored | The cart is normally consumed at checkout and remains consumed after group cancellation. |
| Whole-group cancellation | DeliveryTask | Cancel related pending/in-progress tasks | Shared tasks must not be partially cancelled. |
| Delivery completion | Store ledger | Commission snapshot and settlement | Store pending moves to available and commission is snapshotted. |
| Delivery completion | Driver ledger | Stage earnings | A successful task item creates approved driver earning; failed/cancelled items earn zero. |
| Authentication | Order ownership | Persisted user role/store/refresh state | User/store access is recomputed for each protected request. |

---

## Section H: Duplication and Refactoring Opportunities

1. **Cart ownership**
   - Cart ownership logic exists in `cart.service.assertOwner`.
   - Order checkout should reuse it rather than maintaining an undefined/direct implementation.

2. **Cart consumption**
   - `consumeCart` is exported from `cart.service.js`.
   - Order checkout should use the same service API and session boundary.

3. **Order-state synchronization**
   - Order and OrderGroup status logic appears in `order.service.js`, `deliveryTask.orderProgression.service.js`, and delivery task cancellation paths.
   - A small shared status/synchronization service would reduce inconsistencies, not a module rewrite.

4. **Store balance updates**
   - `Store.updateOne` conditional balance moves are repeated across settlement, refund, payout, and earning reversal.
   - Extracting a guarded balance helper may reduce duplicate error semantics.

5. **Refund state**
   - Wallet purchase refund state is calculated through `getPurchaseRefundState` and partial/full refund allocation helpers.
   - The Order module should continue delegating these calculations rather than duplicating monetary logic.

6. **Delivery cancellation**
   - Order item cancellation and DeliveryTask service each contain state predicates for eligible legs/tasks.
   - A shared predicate set for no-work-completed cancellation could reduce drift.

---

## Section I: Missing Tests

No backend test files were found in the repository inventory. The backend test script references `tests/*.test.js`, but no files match that pattern.

No current frontend test covers order creation or order cancellation.

### Priority P0

| Scenario | Preconditions | Input | Expected result | Assertions |
|---|---|---|---|---|
| Valid wallet checkout | Active cart/store/variant/wallet | Valid owner/revision/subtotal/items/address | 201, group + suborders created | Stock decremented once, purchase transaction allocation complete, cart revision increments, pending Store earnings exist. |
| Cart owner mismatch | Authenticated user differs from ownerId | Wrong ownerId | 409 | No writes, no wallet/stock/cart transaction. |
| Same-revision concurrent checkout | Two requests with same revision | Duplicate payload | One succeeds, one 409 | One group, one purchase, stock decremented once, cart revision increments once. |
| Insufficient stock race | Stock is quantity | Two checkouts exceed stock | At most available quantity succeeds | No oversell, failed transaction fully rolls back. |
| Checkout service helper wiring | Valid request | Valid payload | No ReferenceError | Controller passes fields and service imports cart helpers. |

### Priority P1

| Scenario | Preconditions | Input | Expected result | Assertions |
|---|---|---|---|---|
| Multi-store checkout | Items from 2 stores/regions | Valid cart | One group and 2 orders | Correct store grouping/subtotals/delivery fee/payment. |
| Jawwal Pay checkout | Valid cart | jawwalpay | 501 | No order, stock, balance or transaction changes. |
| Local item partial cancellation before pickup | In-progress local task, no pickup | Cancel one item | Order item inactive, partial refund | Stock restored, fee/subtotal updated, task/earnings recalculated. |
| Local whole-order cancellation before pickup | In-progress local task, no pickup | Cancel last item | Order/group statuses cancel | Group/child payment/refund/store/stock consistent. |
| Rejection after pickup | pickedUpAt set | Cancel item | 409 | No stock/refund/status/task changes. |
| Processed earning refund | Delivered order | Cancel item | Store net/commission reversals | No zero-amount commission transaction. |
| Pending earning refund | Pending/delivery order | Cancel item/order | Pending gross reversed | Pending Store balance and ledger remain consistent. |

### Priority P2

| Scenario | Preconditions | Input | Expected result | Assertions |
|---|---|---|---|---|
| External item cancellation before collection | PENDING/COLLECTING task | Cancel item | Partial cancellation | Legs/tasks/WAIT_ALL/driver earnings remain consistent. |
| External cancellation after collected hub | Hub stage complete | Cancel order/item | 409 or explicitly supported result | Completed stages and fees are not reversed. |
| Shared task and group cancellation | Orders share task/group | Whole group cancel | 409 while shared task active | No partial task/item/status cancellation. |
| Final delivery cancellation | Final task in progress | Cancel | 409 after work started | Verification/task/status unchanged. |
| Partial wallet refund repeated | Partial refunds occur | Repeated item cancellation | Cumulative refunds capped | Purchase allocation and refund status correct. |

### Priority P3

| Scenario | Expected coverage |
|---|---|
| Order list authorization | User only own, seller only own Store, admin all. |
| Order list filter | status, date, buyer/store, search and pagination. |
| Order number search | Only after adding or removing the contract. |
| Sort | createdAt/updatedAt/subtotal/total contract. |
| Delivery task authorization | Driver only assigned task, admin task management. |
| ID validation | Invalid ObjectIds and unsupported fields. |

---

## Section J: Prioritized Fix Roadmap

### 1. Critical fixes

#### Restore the checkout execution path

- **Why:** Checkout cannot execute due to controller field loss and missing service imports.
- **Dependencies:** Cart service, order controller/service, route schema.
- **Possible regressions:** Cart mutation, wallet purchase, stock decrement and response payload.
- **Required tests:** All P0 checkout scenarios.
- **Grouping:** Fix as one checkout integration correction.

### 2. High-priority fixes

#### Align local in-delivery item cancellation with parent state

- **Why:** The admitted in-delivery cancellation state conflicts with the parent lookup.
- **Dependencies:** DeliveryTask status synchronization, pickup confirmation.
- **Possible regressions:** Accidental cancellation after pickup or completed work.
- **Required tests:** P1 local cancellation suite.
- **Grouping:** Fix separately from checkout because it has distinct state-machine impact.

#### Prevent invalid processed-store commission refund records

- **Why:** A zero commission refund violates the Transaction schema and aborts cancellation.
- **Dependencies:** Commission snapshot, Store earning reversal.
- **Possible regressions:** Missing commission refund entries in ledgers or mismatched Store net deductions.
- **Required tests:** P1 processed earning suite.
- **Grouping:** Fix with the Store/commission refund correction.

### 3. Medium-priority improvements

#### Remove or implement unsupported order-number and total sorting contracts

- **Why:** Current API exposes fields that do not map to persisted Order data.
- **Dependencies:** API contract and frontend consumers.
- **Possible regressions:** Existing UI filters/sorting.
- **Required tests:** P3 list/filter/sort tests.

#### Verify real payment linkage and remove stale field

- **Why:** `walletTransactionId` points to a nonexistent model name and is unused.
- **Dependencies:** Wallet Transaction model.
- **Possible regressions:** Any populated OrderGroup response.
- **Required tests:** Payment-reference population and purchase lookup.

### 4. Low-priority cleanup

- Reconcile the 5% vs 10% commission defaults through live configuration documentation.
- Normalize checkout and delivery status naming while preserving persisted API values.
- Remove dead `payWithJawwalPay` placeholder or document the unsupported state consistently.

---

## Section K: Overall Assessment

### Current architectural health

The module is service-oriented and has meaningful transaction boundaries and state guards, but it has a high-impact wiring defect in its central checkout path. Delivery and financial services are detailed, but multiple parts remain dependent on implementation-level consistency that is not covered by tests.

### Data consistency risks

- Checkout helpers are missing or disconnected.
- Cart revision and stock protections are strong when checkout reaches them.
- Parent/child OrderGroup state transitions need one more strict consistency review.
- Order-number persistence is absent despite API support.

### Financial integrity risks

- The wallet payment/refund implementation is generally transactional.
- Store settlement/reversal uses pending/available snapshots and ledger records.
- Zero-value commission refund creation is a confirmed cancellation failure.
- Jawwal Pay remains unimplemented.

### Security risks

No direct order IDOR issue was confirmed:

- Users are scoped to `userId`.
- Sellers are scoped to `req.store._id`.
- Admin routes allow cross-marketplace access.
- Group cancellation scopes a customer to the group user.

The missing checkout wiring prevents normal order creation; it does not create an exposed cross-user read/write path in the inspected implementation.

### Maintainability risks

- `order.service.js` combines checkout, listing, cancellation and financial coordination.
- Several modules duplicate state predicates and delivery/cancellation decisions.
- Lack of backend tests makes concurrency, cancellation and ledger behavior unsafe to change without focused integration coverage.

### Documentation gaps

- Live MongoDB topology/transaction availability is unknown.
- Provider payout/settlement is unknown.
- Deployed commission configuration may differ from model defaults.
- Frontend/backend checkout response envelopes need an explicit contract.

### Recommended order of work

1. Restore and test the checkout path.
2. Add the missing local in-delivery cancellation state transition coverage and fix the parent lookup.
3. Fix processed Store commission refund zero amounts.
4. Align or remove unsupported order-number/total sorting fields.
5. Add P0/P1 integration tests before broader cancellation refactoring.
