# Financial Rules and Money Flow

Financial values are stored as JavaScript numbers, validated/rounded through [`utils/wallet.js`](../../backend/utils/wallet.js). Preserve two-decimal monetary precision and transaction/session boundaries. Delivery fees are the exception: the final OrderGroup fee is rounded to a whole currency unit before storage; driver earning and commission allocations may still have two-decimal precision. The production accounting/reconciliation process is UNKNOWN.

## User wallet

- `Wallet` is one-per-User with stored `withdrawableBalance`, `storeCreditBalance`, currency and freeze/status fields; `totalBalance` is a virtual sum.
- Wallet order payment is transactional and deducts store credit first, then withdrawable balance. A purchase `Transaction` stores amount, order-group reference and original allocations.
- Deposit request creates a pending transaction with proof and transfer provider; admin approval credits withdrawable balance and approves it. If admin approves a corrected amount, service creates a replacement approved deposit transaction and cancels original. With push configured, [deposit approval](../../backend/services/deposit.service.js) records `WALLET_DEPOSIT_APPROVED` in the same session using the approved transaction ID, including the replacement ID for corrected amounts. The [message](../../backend/services/notification.service.js) omits amounts and proof details.
- Withdrawal request reserves funds by decrementing withdrawable balance and creates pending transaction. Full approval changes status; partial approval (less than requested amount) restores the remaining difference to withdrawable balance, creates a replacement approved withdrawal transaction, and cancels the original; rejection restores the full amount in a transaction.
- Full/partial refunds use the purchase transaction plus approved refund history to cap cumulative refunds. For partial refunds, the implementation refunds the withdrawable allocation first, then store credit; a full refund restores the remaining original allocations.

## Coupon funding and influencer payouts

[Coupon discounts](COUPONS.md) reduce customer payments and refundable amounts. Store and driver bases stay gross. Net realized platform profit subtracts delivered group discounts and approved rewards, then adds approved reversals. External payouts settle the liability once. [Influencer earnings](../../backend/services/influencer.service.js) use separate Transaction types excluded from wallet history. Manual deposits reject coupon fields.

## Store balances, commission, payout

- Store's embedded `{pending, available}` balance is the stored balance source for merchant dashboard/payout operations. The Transaction ledger records net earnings, platform commission, reversals/refunds and payouts.
- Checkout reads `PLATFORM_COMMISSION_RATE` for general Stores or the required `RESTAURANT_COMMISSION_RATE` for restaurant Stores, saves the selected percentage and calculated gross/commission/net in `Order.financialSnapshot`, creates one pending `STORE_EARNING` for the net amount and, when commission is greater than zero, one pending `PLATFORM_COMMISSION` for the commission. Configured values must be between 0 and 100; general Stores default to 7 when unset, while restaurant Stores have no hardcoded default and checkout errors if their setting is missing. A configured rate of 0 remains 0. For existing deployments, `PLATFORM_COMMISSION_PERCENTAGE` remains a fallback alias for `PLATFORM_COMMISSION_RATE` only; it is never used for restaurants.
- Checkout increments `Store.balance.pending` only by `STORE_EARNING.storeNetEarnings`; it does not add gross or platform commission to Store pending funds.
- When all Order delivery legs complete, `completeStoreEarnings` changes the existing pending earning and commission transactions to `approved`, reduces pending by the snapshot net amount and increases available by the same amount. It creates no additional transactions. Before deploying this status change, convert existing transaction records with status `completed` to `approved` in the production database; verify the deployed Transaction collection name before applying the update.
- Full cancellation before completion changes existing earnings/commission to `cancelled` and removes pending net from Store pending balance. It creates no refund transactions.
- Partial cancellation before completion uses the saved commission percentage to recalculate the remaining eligible amount, store net and platform commission. It adjusts pending balances, keeps the original `STORE_EARNING` and `PLATFORM_COMMISSION` records `pending` until delivery or full cancellation, and records non-zero `STORE_EARNING_REFUND`/`PLATFORM_COMMISSION_REFUND` differences in `pending` status (which `completeStoreEarnings` promotes to `approved` upon delivery, or `cancelPendingStoreEarning` sets to `cancelled` if the remaining order is cancelled).
- Refund of a processed Order uses the saved percentage, records non-zero store and commission refund transactions, updates the original transaction statuses and advances `financialSnapshot.refundedEligibleAmount`.
- Admin store payout checks available funds, deducts them, and records approved `STORE_PAYOUT` through the idempotency wrapper.
- Existing orders keep their saved commission percentage for cancellations and refunds. Changing either commission environment variable affects only new orders processed after the backend picks up the new value. Refund and cancellation calculations use the order snapshot, not current environment settings.
- A processed Store refund uses the original Order financial snapshot percentage and requires sufficient available Store balance; it deducts net, records commission/store refunds, and advances refunded amount. Pending earning cancellations reverse pending gross instead.

## Driver earning and payout

- `calculateTaskDriverEarnings` takes a 70% pool of OrderGroup's delivery fee. Local delivery uses its type-specific stage percentage; external modes split the pool across eligible delivery modes/stages and deterministically distribute cents across Orders/legs.
- The remaining 30% of OrderGroup's `deliveryFee` is permanently allocated as the platform's delivery share; when an `OrderGroup` transitions to `DELIVERED` inside `completeDeliveryTask` or after sibling cancellation in `cancelOrderItem`, an approved `DELIVERY_PLATFORM_COMMISSION` (`delivery_platform_commission`) transaction is recorded idempotently per `OrderGroup` (`referenceId: orderGroup._id`).
- After item cancellation, recalculated `deliveryFee` (when no sibling leg completed) is capped at the previously stored `OrderGroup.deliveryFee`.
- Default stage percentages: local 100%; `MIXED_EXTERNAL` collection 25%, transfer 35%, final 40%; `COLLECTING_FINAL` collection 38.46%, final 61.54%. Admin can store overrides per delivery mode.
- A driver's successful task item creates an approved `DRIVER_EARNING` transaction with a stable task/order idempotency key. Failed/cancelled task items earn zero.
- Driver balance is calculated from approved `DRIVER_EARNING` minus approved `DRIVER_PAYOUT`; there is no separate stored driver Wallet balance in this service. Admin payout is protected by idempotency and driver-document serialization.

## Consistency boundaries and risks

- Several money flows use `withTransaction`; checkout/order cancellation and task completion use explicit sessions. Keep all balance and ledger updates in one session and preserve conditional balance updates.
- `WalletIdempotency` stores request hash and cached result; reusing a key with a different payload yields 409. Only the routes/services that actually call this wrapper are idempotent—do not infer universal Idempotency-Key enforcement from the old API draft.
- Deposit/withdrawal requests are not wired through the same idempotency wrapper in the inspected services; route validators do not require the header.
- Verified paid responses from Jawwal Pay are used to settle checkout in [the payment service](../../backend/services/jawwalPayPayment.service.js). Live provider reconciliation and payout execution are UNKNOWN. Admin payout status records document ledger activity.
- Reconciliation/reporting against actual provider statements and transactional outbox support are UNKNOWN.
