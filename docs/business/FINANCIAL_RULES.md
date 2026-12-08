# Financial Rules and Money Flow

Financial values are stored as JavaScript numbers, validated/rounded through [`utils/wallet.js`](../../backend/utils/wallet.js). Preserve two-decimal monetary precision and transaction/session boundaries. The production accounting/reconciliation process is UNKNOWN.

## User wallet

- `Wallet` is one-per-User with stored `withdrawableBalance`, `storeCreditBalance`, currency and freeze/status fields; `totalBalance` is a virtual sum.
- Wallet order payment is transactional and deducts store credit first, then withdrawable balance. A purchase `Transaction` stores amount, order-group reference and original allocations.
- Deposit request creates a pending transaction with proof and transfer provider; admin approval credits withdrawable balance and approves it. If admin approves a corrected amount, service creates a replacement approved deposit transaction and cancels original.
- Withdrawal request reserves funds by decrementing withdrawable balance and creates pending transaction. Approval changes status; rejection restores amount in a transaction.
- Full/partial refunds use the purchase transaction plus approved refund history to cap cumulative refunds. For partial refunds, the implementation refunds the withdrawable allocation first, then store credit; a full refund restores the remaining original allocations.

## Store balances, commission, payout

- Store's embedded `{pending, available}` balance is the stored balance source for merchant dashboard/payout operations. The Transaction ledger records related gross earning, reversals, commission, net earning, refunds and payouts.
- Checkout creates a pending gross `STORE_ORDER_AMOUNT` for the Order subtotal and increments `Store.balance.pending`.
- When all Order delivery legs complete, `completeStoreEarnings` snapshots current commission and calculates:
  - commission = round(gross eligible amount × percentage / 100)
  - store net = gross eligible amount − commission
- It reduces pending by post-cancellation gross and increases available by net; transaction records and Order financial snapshot are written in the same session.
- Admin store payout checks available funds, deducts them, and records approved `STORE_PAYOUT` through the idempotency wrapper.
- Current effective service fallback commission is 5%; model schema default is 10%. The service upsert explicitly supplies 5, so schema default is not the service fallback. Confirm live `global` config before relying on either.
- A processed Store refund uses the original Order financial snapshot percentage and requires sufficient available Store balance; it deducts net, records commission/store refunds, and advances refunded amount. Pending earning cancellations reverse pending gross instead.

## Driver earning and payout

- `calculateTaskDriverEarnings` takes a 70% pool of OrderGroup's delivery fee. Local delivery uses its type-specific stage percentage; external modes split the pool across eligible delivery modes/stages and deterministically distribute cents across Orders/legs.
- Default stage percentages: local 100%; `MIXED_EXTERNAL` collection 25%, transfer 35%, final 40%; `COLLECTING_FINAL` collection 38.46%, final 61.54%. Admin can store overrides per delivery mode.
- A driver's successful task item creates an approved `DRIVER_EARNING` transaction with a stable task/order idempotency key. Failed/cancelled task items earn zero.
- Driver balance is calculated from approved `DRIVER_EARNING` minus approved `DRIVER_PAYOUT`; there is no separate stored driver Wallet balance in this service. Admin payout is protected by idempotency and driver-document serialization.

## Consistency boundaries and risks

- Several money flows use `withTransaction`; checkout/order cancellation and task completion use explicit sessions. Keep all balance and ledger updates in one session and preserve conditional balance updates.
- `WalletIdempotency` stores request hash and cached result; reusing a key with a different payload yields 409. Only the routes/services that actually call this wrapper are idempotent—do not infer universal Idempotency-Key enforcement from the old API draft.
- Deposit/withdrawal requests are not wired through the same idempotency wrapper in the inspected services; route validators do not require the header.
- No external payment gateway settlement exists for Jawwal Pay; no automated external payout execution was found. Admin status changes are not evidence of a provider transfer.
- Reconciliation/reporting against actual provider statements and transactional outbox support are UNKNOWN.
