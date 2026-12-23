# Project Structure and Module Registry

## Repository map

| Path | Responsibility |
|---|---|
| `backend/app.js`, `backend/index.js` | Express setup, route mounting, Mongo connection, listen |
| `backend/netlify.toml`, `backend/netlify/functions/api.js`, `backend/public/index.html` | Optional Netlify Functions `serverless-http` adapter, redirects, and isolated static publish dir |
| `backend/routes/` | Active API route declarations and middleware chain |
| `backend/controllers/` | HTTP handlers and response mapping |
| `backend/services/` | Domain operations, transactions, aggregation |
| `backend/models/` | Mongoose collections and embedded schemas |
| `backend/schemas/` | Request validation |
| `backend/middleware/` | Auth, errors, uploads, rate limiters |
| `backend/config/`, `backend/constants/`, `backend/utils/` | Configuration, enumerations, shared logic |
| `frontend/app/` | Next.js pages/layouts |
| `frontend/components/` | Shared layout, home, and UI components |
| `frontend/context/` | Auth and cart state |
| `frontend/features/` | Feature-specific API services, hooks, queries, components, types |
| `frontend/shared/`, `frontend/lib/`, `frontend/types/` | Shared transport, formatting/config, types |

Generated `.next/`, `node_modules/`, build output and local environment files are not source-of-truth code and were excluded from discovery.

## Backend module registry

| Module | Main implementation | Models / public interfaces | Important rules |
|---|---|---|---|
| Auth and user | `authController`, `user.controller`, `user.service`, `authRoutes`, `user.route` | User, OTP, RefreshToken; `/api/auth`, `/api/users` | Phone verification, token families, role/status restrictions |
| Store | `storeController`, `store.service`, `storeRoutes` | Store; `/api/stores` | One Store per owner; admin approval activates seller |
| Catalog | `productController`, `product.service`, `variantController`, `categoryController` | Category, Product, Variant; `/api/products`, `/api/categories` | Seller-owned products; public listing filters active/approved state |
| Cart | `cart.controller`, `cart.service` | Cart; `/api/cart` | Customer-owned, revision compare-and-set, up to 50 items |
| Orders | `order.controller`, `order.service` | OrderGroup, Order | One suborder per store; stock/payment/cart updates are transactional |
| Reviews | `review.controller`, `review.service` | Review; `/api/reviews` | Delivered-order ownership and item checks; transactional Product rating counters |
| Delivery | `delivery.controller`, `deliveryTask.*`, `delivery.service`, `hub.controller`, `region.service` | DeliveryTask, Hub, Region | Task items represent Order delivery-plan legs; transitions are guarded |
| Customer wallet | `walletController`, `walletService`, deposit/withdrawal services | Wallet, Transaction, WalletIdempotency | Separate withdrawable and store-credit balances; see financial reference |
| Store ledger | `storeBalance.service`, `transaction.service` | Store.balance, Transaction | Pending gross; available net after delivery/commission |
| Admin settings | `admin.controller`, `deliveryEarningsConfig.service` | DeliveryEarningsConfig | Admin-only delivery settings; order commission uses `PLATFORM_COMMISSION_RATE` for general Stores or `RESTAURANT_COMMISSION_RATE` for restaurants and is saved in each order snapshot |
| Notifications | `notification.controller`, `notification.service`, `notification.route` | Notification | Polling retrieval/read state; transaction-aware creation is invoked from delivery assignment and checkout order creation |

## Frontend module registry

| Feature | Main locations | Role |
|---|---|---|
| Auth | `features/auth/`, `context/AuthContext.tsx`, `app/auth/` | Login, registration, recovery, session state |
| Cart / checkout | `features/cart/`, `context/CartContext.tsx`, `app/cart/`, `app/checkout/` | Guest-local/cart API state and checkout UI |
| Catalog | `features/catalog/`, `app/product/`, `app/store/`, `components/home/` | Product/store browsing and category UI |
| Orders | `features/orders/`, `app/orders/`, `app/merchant/orders/` | Customer and seller order views |
| Reviews | `features/reviews/`, `app/account/reviews/`, `app/product/[id]/` | Product ratings, paginated reviews, eligible customer submissions and review management |
| Merchant | `features/merchant/`, `app/merchant/` | Store dashboard and product editing |
| Notifications | `features/notifications/` | Shared polling unread-count badge, paginated dropdown, read state and role navigation |
| Admin | `features/admin/`, `app/admin/` | Admin store/product/category/wallet UI |
| Wallet | `features/wallet/`, `app/account/wallet/` | Wallet, deposit/withdrawal and transaction UI |
| Shared app | `shared/lib/coreApi.ts`, `components/layout/`, `context/` | API transport, app shell and client state |

UI pages are not proof that the corresponding server workflow exists. In particular `/returns` is informational; there is no backend return route.
