# System Overview

## Purpose and scope

Sadeem is implemented as a multi-store marketplace: customers browse products, keep a cart, pay through a wallet at checkout, and receive orders through local or hub-based delivery. Sellers manage their store and products; administrators manage approvals, users, delivery operations, and financial settings. This description is derived from the checked-in app and does not validate real-world operations.

## Components

```mermaid
flowchart LR
  Browser[Browser] --> Web[Next.js App Router]
  Web -->|/api rewrite, cookies| API[Express API]
  API --> Mongo[(MongoDB / Mongoose)]
  API --> Cloud[Cloudinary images]
  API --> SMS[HiFive-compatible SMS endpoint]

```

- Web client: [`frontend/app/`](../../frontend/app/), feature services under [`frontend/features/`](../../frontend/features/), shared request wrapper at [`frontend/shared/lib/coreApi.ts`](../../frontend/shared/lib/coreApi.ts).
- API bootstrap: [`backend/index.js`](../../backend/index.js) and [`backend/app.js`](../../backend/app.js).
- Data: MongoDB models under [`backend/models/`](../../backend/models/).
- Media: in-memory Multer upload followed by Cloudinary upload middleware.
- SMS: OTP messages use a configurable HTTP endpoint; see [integrations](../integrations/EXTERNAL_SERVICES.md).

## Roles and key entities

Backend roles are `user`, `seller`, `admin`, and `driver` (see [`backend/constants/enums.js`](../../backend/constants/enums.js)). A seller account is coupled to a one-owner Store and seller routes require an active, approved Store. Main entities include User, Store, Category, Product, Variant, Cart, OrderGroup, Order, DeliveryTask, Wallet, Transaction, Region, and Hub. Relations and caveats are in the [database reference](../database/DATABASE_OVERVIEW.md).

## Main workflows

1. Customer account registration creates a User and, for customer role, a Wallet; phone verification activates the customer. Seller registration creates a pending Store; Store approval activates the seller.
2. The client sends cart operations to the API for authenticated customers; the API keeps a revisioned cart. Guest cart behavior is browser-local.
3. Checkout revalidates products, variants, stock, categories, stores, destination and price; groups items by store; calculates fee and delivery plans; charges wallet; creates OrderGroup/Orders and pending Store earnings; reduces stock and consumes the cart in a MongoDB transaction.
4. Admins create and assign delivery tasks from eligible ready legs. Drivers start tasks and complete stage-specific work; completion advances order state and records driver earnings. All Orders in a qualifying external OrderGroup must reach the final collection Hub before final delivery is released.
5. When an Order is delivered, the service moves its remaining gross Store earning from pending to available after applying the current platform commission snapshot.

Workflow details: [order/delivery](../business/ORDER_DELIVERY_LIFECYCLE.md), [financial rules](../business/FINANCIAL_RULES.md).

## Implementation boundaries

- Jawwal Pay is an accepted enum but checkout explicitly responds `501`; only wallet checkout is implemented.
- Customer return/exchange processing is implemented under `/api/returns` ([`backend/services/returnRequest.service.js`](../../backend/services/returnRequest.service.js), [`backend/models/ReturnRequest.model.js`](../../backend/models/ReturnRequest.model.js), [`backend/models/PlatformSetting.model.js`](../../backend/models/PlatformSetting.model.js)) for general-store `DELIVERED` orders within the configured window (default `24` hours); restaurant orders are excluded from returns, exchanges, and post-delivery compensation.
- The [Node entry point](../../backend/index.js) runs Jawwal Pay maintenance and optional merchant, driver and customer Web Push dispatch.
- Backend can start listening after database connection failure; database-backed requests are not thereby available.
- Region routing uses fixed operational route constants as well as Region records. Details and limits are in [known issues](../maintenance/KNOWN_ISSUES.md).

## Evidence pointers

Entry and mounted routes: [`backend/app.js`](../../backend/app.js). Checkout: [`backend/services/order.service.js`](../../backend/services/order.service.js). Delivery task progression: [`backend/services/deliveryTask.service.js`](../../backend/services/deliveryTask.service.js) and [`backend/services/deliveryTask.orderProgression.service.js`](../../backend/services/deliveryTask.orderProgression.service.js). Store settlement: [`backend/services/storeBalance.service.js`](../../backend/services/storeBalance.service.js).
