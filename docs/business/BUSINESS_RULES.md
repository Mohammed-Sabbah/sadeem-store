# Business Rules

Status vocabulary: **Implemented** means directly enforced by current route/service/model logic; **Partial** means only part of the described product behavior exists; **Not implemented** means no backend workflow was found. These are repository findings, not policy approval.

| ID | Domain / rule | Conditions and behavior | Entities / implementation | Status |
|---|---|---|---|---|
| AUTH-01 | Account phone verification | Registration creates an inactive account and OTP; a valid OTP within 10 minutes activates a customer. | User, OTP; `controllers/authController.js` | Implemented |
| AUTH-02 | Seller approval gate | Seller registration creates pending Store; successful phone verification sets seller status pending approval; Store approval activates both Store and owner. | User, Store; `authController.js`, `storeController.js` | Implemented |
| AUTH-03 | Session validity | Protected requests require active nondeleted User and active unrevoked refresh-token family; access cookie is 15 minutes, refresh cookie 15 days. | User, RefreshToken; `middleware/auth.js`, `config/cookies.js` | Implemented |
| USER-01 | Role set | Server roles are `user`, `seller`, `driver`, `admin`; route middleware enforces roles. | `constants/enums.js`, route modules | Implemented |
| STORE-01 | Store ownership | Store has unique owner reference. Seller routes resolve the owner's Store; seller access needs active, approved, not-deleted Store. Sellers can toggle `isTemporarilyPaused` via `PATCH /api/stores/me` or `PATCH /api/stores/me/toggle-status` without losing dashboard access. | Store; `middleware/auth.js`, `store.service.js`, `storeController.js` | Implemented |
| STORE-02 | Restaurant stores & direct delivery | Restaurant stores (`storeType: 'restaurant'`) require `openingTime`/`closingTime`, cannot be mixed with general stores or other restaurants in a cart/order, and use `RESTAURANT_DIRECT` delivery with `MIN_FEE` (8 ILS), `MAX_FEE` (60 ILS), and `MAX_RESTAURANT_DISTANCE_KM` (25 km). | Store, Order, `storeHours.js`, `delivery.service.js`, `deliveryPlan.js` | Implemented |
| CAT-01 | Category-gated variants | Variant attributes are checked against category attribute definitions; category updates/removals have compatibility checks. | Category, Product, Variant; `categoryController.js`, `product.service.js`, `variantController.js` | Implemented |
| PROD-01 | Public catalog visibility | Product and Variant must be active, approved, and not deleted; Category and Store/owner availability also gate checkout/public data. | Catalog services/controllers | Implemented |
| PROD-02 | Stock | Checkout checks quantity and conditionally decrements stock in transaction; cancellations restore inventory for cancelled items. | Variant, Order; `order.service.js` | Implemented |
| CART-01 | Cart ownership/revision | Customer cart mutations require matching owner and revision; cart permits up to 50 unique variant entries and quantity up to 1000 per item. | Cart; `cart.service.js`, `cartSchema.js` | Implemented |
| ORDER-01 | Multi-store checkout | Cart lines are repriced and grouped by Store. A checkout creates one OrderGroup and one Order per Store, then wallet-charges, writes pending Store earnings, decrements stock and consumes cart. | Cart, OrderGroup, Order; `order.service.js` | Implemented |
| ORDER-02 | Payment options | `wallet` is processed transactionally. `jawwalpay` creates a payment attempt and reservations, then creates the OrderGroup/Orders only after verified paid status. | JawwalPayment, OrderGroup; `jawwalPayPayment.service.js`, `order.service.js` | Implemented |
| ORDER-03 | Customer/group cancellation | Only a pending OrderGroup with all child Orders pending can be cancelled by customer/admin; wallet purchase is refunded, stock restored, pending Store earnings reversed. | OrderGroup, Order, Transaction; `order.service.js`, `walletService.js` | Implemented |
| ORDER-04 | Item cancellation | Seller can cancel an active item in eligible states. Driver cancellation exists for unavailable items in supported task states. Refund amount, delivery fee and store earnings are recalculated. | Order item, Variant, financial services | Implemented with state restrictions |
| DELIVERY-01 | Delivery plans | Local deliveries use a direct Store→Customer leg; external ones use collection/Hub transfer/final-delivery legs on a fixed regional route. Final collection prefers an active Hub in the customer region; when absent, it falls back to the nearest active Hub on the regional route. Active hubs are required along the chosen plan. | Order plan, Hub, Region; `utils/deliveryPlan.js`, `order.service.js` | Implemented |
| DELIVERY-02 | Task assignment | Admin creates a task from Orders' next ready legs (task starts pending), assigns an active driver, then driver starts. | DeliveryTask; `deliveryTask.service.js` | Implemented |
| DELIVERY-03 | Task completion | Stage outcomes update task item and Order leg/status; failed outcomes reset leg for retry; final delivery is gated by OrderGroup collection and verification code. | DeliveryTask, OrderGroup, Order | Implemented |
| DELIVERY-04 | Returns | No backend return, exchange, inspection-at-door, or return-fee workflow was found. The `/returns` page contains policy copy only. | Frontend page, no matching backend route | Not implemented |
| FIN-01 | Wallet balance types | User Wallet stores withdrawable and store-credit balances separately; purchase consumes store credit first, then withdrawable. | Wallet; `walletService.js` | Implemented |
| FIN-02 | Refund allocation | Refunds are capped by approved purchase/refund history. Partial refunds restore withdrawable allocation first, then store credit; full refund restores the remaining original allocations. | Transaction; `walletService.js` | Implemented |
| FIN-03 | Store settlement | Gross Order earnings start pending; on delivery, platform commission is deducted and remaining net becomes available. Commission inputs/snapshot are persisted. | Store, Transaction, Order snapshot; `storeBalance.service.js` | Implemented |
| FIN-04 | Driver earnings | A configured share of delivery fee is allocated to delivery stages and recorded on successful task-item completion. | DeliveryTask, Transaction; `deliveryTask.earnings.service.js` | Implemented |
| FIN-05 | Payouts | Store/driver payouts are admin initiated; driver balance is calculated from approved earnings less approved payouts. | Store, Transaction; `storeBalance.service.js`, `delivery.service.js` | Implemented |
| ADMIN-01 | Administration | Admin routes manage catalog approvals, users/drivers, stores, regions, hubs, commissions, delivery earnings and transaction review. | Route modules in [API reference](../api/API_ENDPOINTS.md) | Implemented |

## Conflicts and unknowns

- Jawwal Pay checkout creates a pending `JawwalPayment` and settles/notifies stores only after provider `paid` confirmation; refunds for settled Jawwal Pay orders credit the user's `storeCreditBalance` because no provider refund endpoint is used.
- Frontend return-policy copy promises inspection/exchange/refund behaviors absent from backend.
- Root README's earlier fixed 10-shekel delivery statement does not match server fee calculation.
- Real-world payout settlement provider, operating procedures, production values, and external payment accounts are UNKNOWN.
- An implementation detail is not evidence that it is the approved business policy.
