# Module Dependencies

Edges below are based on imports and direct service calls, not names alone.

```mermaid
graph TD
  Auth[Auth/User] --> UserModel[User / Store / Wallet]
  Catalog[Catalog] --> Category[Category]
  Catalog --> Store[Store]
  Cart[Cart] --> Catalog
  Orders[Orders] --> Cart
  Orders --> Catalog
  Orders --> Wallet[Wallet / Transaction]
  Orders --> DeliveryPlan[Region / Hub / Delivery plan]
  Orders --> StoreLedger[Store balance / transactions]
  Reviews[Reviews] --> Catalog[Product]
  Reviews --> Orders
  Reviews --> UserModel[User]
  Delivery[Delivery tasks] --> Orders
  Delivery --> Hubs[Hub / Region]
  Delivery --> StoreLedger
  Delivery --> DriverLedger[Transaction driver earnings]
  StorePayout[Store payout] --> StoreLedger
  DriverPayout[Driver payout] --> DriverLedger
  Frontend[Frontend feature services] --> API[Express routes]
  API --> Controllers[Controllers]
  Controllers --> Services[Domain services]
  Services --> Models[Mongoose models]
```

## Critical edges and change impact

| Source → target | Evidence / reason | What can break |
|---|---|---|
| Auth middleware → User, Store, RefreshToken | [`middleware/auth.js`](../../backend/middleware/auth.js) reloads identity/session and sets `req.store` | Role, account status, seller approval or refresh family changes affect almost every protected route |
| Products/Variants → Category and Store | [`services/product.service.js`](../../backend/services/product.service.js), variant controllers validate category attributes and owner store | Approval/public visibility, stock and category changes can invalidate cart/checkout |
| Cart → Variant/Product/Store/Category/User | [`services/cart.service.js`](../../backend/services/cart.service.js) reconstructs item display and availability | Catalog shape/availability changes affect persistent cart display and checkout |
| Order service → Catalog + Cart + Wallet + Store + Region/Hub | [`services/order.service.js`](../../backend/services/order.service.js) performs validation, charge, stock changes, Order creation and cart consumption | Breaking any participant risks stale pricing, oversell, charged-without-order or inconsistent delivery plans; keep the transaction boundary |
| Order service → DeliveryTask services | Cancellation and checkout use task cancellation, WAIT_ALL release and driver earning recalculation | Cancellation/state changes can orphan tasks or alter later-stage readiness/earnings |
| Review service → Product + Order + User | [`review.service.js`](../../backend/services/review.service.js) checks delivered order ownership and item state, then updates Product rating counters transactionally | Item cancellation, order delivery status, or transaction support affects eligibility and counter consistency |
| Public reviews → Product visibility | [Product details and public reviews share visibility checks](../../backend/services/publicProduct.service.js) | A private review status lookup uses the authenticated customer and a single product ID |
| Delivery task service → Order + OrderGroup + Store ledger + Transaction | [`deliveryTask.service.js`](../../backend/services/deliveryTask.service.js), order progression and earnings services | Task completion drives order statuses, delivery-code use, driver earnings and Store settlement |
| Store balance → Transaction + commission environment settings | [`storeBalance.service.js`](../../backend/services/storeBalance.service.js) maintains pending/available and ledger records | Select the general Store or restaurant setting at checkout; snapshot the percentage for reversals and keep balance and ledger changes atomic |
| Delivery fee → Region + coordinates + order grouping | [`delivery.service.js`](../../backend/services/delivery.service.js) calculates per-region distance/store fee | Fee changes affect checkout totals, refunds, and driver payout pool |
| Frontend → API | `features/*/services`, shared `coreApi.ts`; paths mounted in [`backend/app.js`](../../backend/app.js) | A client path can silently drift; use the route matrix, not UI service assumptions, as server contract |

## Shared technical dependencies

- `utils/responses.js` sets response shape; `middleware/errorHandler.js` maps exceptions.
- `constants/enums.js` is shared by most models/services and defines persisted status strings.
- `utils/wallet.js` and money helpers govern rounding/precision.
- `config/db.withMongoTransaction` is used by some workflows, while others create sessions directly; transaction fallback behavior is not uniform.

Before changing a dependency, search all imports/callers and inspect the state-transition and financial workflows in the linked domain references.
