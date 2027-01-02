# Coupons and influencer earnings

[تقرير التوسعة بالعربية وأمثلة الإعداد](COUPONS_REPORT_AR.md)

## Scope and ownership

A customer keeps role `user`. Admins link a verified active account through [influencer management](../../frontend/app/admin/influencers/page.tsx). New customers use the existing phone registration flow. [User](../../backend/models/User.js) stores an optional hidden profile with the creating admin, marketing switch and a write revision. The profile is absent on ordinary accounts. The login and current-user responses expose `isInfluencer` for navigation. [My dashboard](../../frontend/app/account/influencer/page.tsx) uses the authenticated ID exclusively. Disabling marketing blocks reservations while keeping existing orders, history and admin settlement available. Account-level suspension still applies.

[Coupon management](../../frontend/app/admin/coupons/page.tsx) uses one form. Codes are trimmed, uppercase ASCII letters, digits, underscores or hyphens, 1–40 characters. Code, type and owner cannot be edited. Percentages run from 0.01 to 100. An influencer coupon requires a non-negative fixed ILS reward. A general coupon has neither owner nor reward. The optional minimum refers to products before coupon discount. The cap limits the discount. An expired coupon must also be switched off before another code can be activated for that owner. Historical records have no delete route.

## Eligibility and calculation

[Admin configuration](../../frontend/app/admin/coupons/page.tsx) uses the existing [Gaza date helpers](../../frontend/features/orders/orderTiming.ts). The API stores instants, start inclusive and expiry exclusive, with the manual active switch required. Optional conditions intersect. [Save and pricing](../../backend/services/coupon.service.js) use these defaults and rules.

- Every general code allows one occupied use per customer, including old codes with higher or absent limits. Influencer codes keep the stricter single slot across all influencers. A released reservation frees the slot. The optional total limit still counts all customers.
- Optional deliveryArea uses the [region catalog](../../backend/services/region.service.js). The admin can target a whole active region or one of its cities, independently of the store. For Nuseirat only, select central and nuseirat. The quote and order both check the submitted delivery address against that pair and the catalog. This is address matching, without GPS boundary verification. Existing coupons without an area cover all destinations.
- Both reserved and used records count. The checkout transaction writes the coupon version after checking counts so concurrent decisions conflict and retry with fresh data. A unique partial index covers first-order reservations across codes. Only delivered, paid groups establish returning status. Recent means registration within the configured rolling number of 24-hour days plus a delivered paid group.
- Scope defaults to all stores and restaurants. The restaurants and stores options use the current restaurant and general classifications respectively. Selected scope uses existing Store IDs. Checkout already allows multiple general stores or one restaurant. Scope affects both the product base and minimum. An order with no eligible store is rejected.
- Percentage and fixed discounts apply once to eligible products. Free delivery and fixed delivery reductions apply once to the group fee, only when all participating stores qualify. Mixed eligibility cannot safely split a shared fee. The maximum limits any method. The original gross fee is preserved. A zero discount or zero payable amount rejects checkout before payment.

## Checkout and refunds

1. [Checkout](../../frontend/app/checkout/page.tsx) requests server totals for the current cart and address. Applying a code requests a new quote, with no reservation. The payable amount and wallet check use the server total. Removing the code restores the base quote. The final request carries the normalized code and expected total in its idempotency payload. A mismatch stops checkout for review.
2. [Order creation](../../backend/services/order.service.js) prices actual variants, including sale prices, restaurants and multiple stores. Delivery is excluded from the product base. [Discount allocation](../../backend/utils/coupon.js) rounds the product discount to agora, then assigns the remainder by descending fractional share and variant ID. Zero payable totals and discounts below one agora are rejected. One group shares one discount.
3. The [coupon service](../../backend/services/coupon.service.js) checks type-specific eligibility, expiry, owner activity and self-use. Reservation writes conflict with concurrent configuration and profile changes. MongoDB partial unique indexes enforce the occupied slots. Wallet purchase, reservation, orders, inventory and cart updates share the checkout transaction. Jawwal Pay reserves against the payment before provider initiation. Its amount is the discounted amount. Recovery uses the original checkout key and stored payload. Finalization checks line values, quantities, delivery fee and amount against the frozen snapshot before attaching the group. A changed coupon cannot reprice the reservation.
4. [Payment reconciliation](../../backend/services/jawwalPayPayment.service.js) keeps unknown outcomes and retryable OTP rejections reserved. Expiry triggers reconciliation and possible provider cancellation. Confirmed terminal failure releases the reservation. A verified late capture discovered through a provider query after release goes through `refundUnfulfillablePaidPayment`. It cannot reclaim a released slot. There is no new webhook.
5. Cancellation recalculates the remaining gross subtotal, existing delivery charge rules and only the original shares for surviving lines. A delivery discount is limited to the lower of its frozen amount and the remaining gross fee. Refund the difference between old and new payable totals with existing cumulative refund caps. For a 100 ILS basket, 5 delivery and 10% off, payment is 95. Cancelling a 40 line returns 36 with unchanged delivery. Full cancellation then returns the remaining 59. Wallet allocations follow the existing purchase ledger. Jawwal Pay refunds go to `storeCreditBalance`. Releasing a reservation removes it from pending earnings and retains its history. Deposits reject coupons. Manual deposit policy is unchanged.

## Delivery and accounting

[Group progression](../../backend/services/deliveryTask.orderProgression.service.js) serializes concurrent sibling transitions for coupon groups. The final non-cancelled child reaching delivery or cancellation of the last outstanding sibling can trigger approval. A paid group requires evidence of the original approved or partially refunded wallet purchase, or the settled paid Jawwal payment. The transaction marks usage used and records at most one approved positive fixed reward per group with paid products remaining. A zero reward or fully discounted products produce no credit. Usage remains consumed on completion.

[Influencer balances](../../backend/services/influencer.service.js) sum approved rewards less approved payouts and reversals in agora. Reserved amounts are indicative only. The payout endpoint records an already completed external payment. The admin supplies the date, amount, globally unique normalized reference and optional notes. The existing idempotency record, profile write, balance check, ledger entry and audit share a transaction. Reuse the same key and body after an uncertain response. Reconcile the external receipt before paying again. Each payment can cover multiple rewards or part of one. Customer wallet reads exclude these types, including direct transaction lookup.

Merchant commission and net earnings use gross product values. The driver pool still uses the delivery fee. Both [overview](../../backend/services/adminOverview.service.js) and [order reports](../../backend/services/order.service.js) subtract remaining discounts on delivered groups plus approved rewards less approved reversals. Payouts settle an existing liability and contribute no second cost. The reports attribute costs to the matching delivered group, including for historical date filters.

### Returns after delivery

[Admin settlement](../../backend/services/returnRequest.service.js) reads the immutable product shares. For a partial quantity it subtracts the difference of rounded cumulative shares, so returning a line in parts preserves its original net. Delivery discounts cannot reduce the net product price. A custom refund exceeding the net is rejected. Exchanges use the same net as their credit against replacement products. Independent compensation keeps its existing rules.

[Coupon settlement](../../backend/services/coupon.service.js) records returned product shares in OrderGroup.returnedCouponDiscount for reports. A delivered service retains its delivery discount. The last paid eligible product returned or exchanged triggers one approved reward reversal if a reward existed. This uses the influencer profile write, group reference, deterministic transaction key and admin audit within settlement. Prior payouts remain intact. A negative balance offsets future earnings. Completed usage remains consumed. Existing settled records are not backfilled.

## Release checklist

1. Verify a transaction-capable replica set or sharded deployment with compatible unique indexes. Check server and feature compatibility version for partial filters with `$in` (MongoDB 6.0 or later). The isolated test uses MongoDB 7.0.24. Production version is unknown. Confirm backups and test on staging. Existing users and groups need no backfill.
2. Before accepting any coupon writes, inspect existing indexes and possible duplicate keys in [Coupon](../../backend/models/Coupon.model.js), [CouponUsage](../../backend/models/CouponUsage.model.js) and [Transaction](../../backend/models/Transaction.model.js). Verify the target database independently. For any previously populated collection, group records matching each partial filter by its key and resolve collisions through review. Never discard financial history.
3. From a controlled deployment session in `backend`, use an explicitly selected connection, disable automatic index creation and compare the schema declarations against current indexes. The following is an operator example for an already connected Mongoose session. Review output before running the second loop. Avoid `syncIndexes`. Keep the existing unique general usage index if present. No index drop or data migration is required for delivery targeting or single use. Verify the declared partial indexes before enabling writes.

```js
const models = [
  require('./models/Coupon.model'),
  require('./models/CouponUsage.model'),
  require('./models/Transaction.model'),
]
for (const model of models) {
  console.log(model.db.name, model.collection.name, model.schema.indexes(), await model.diffIndexes())
}
for (const model of models) {
  await model.createIndexes()
  console.log(model.collection.name, await model.listIndexes(), await model.diffIndexes())
}
```

4. Confirm no missing indexes and check keys, uniqueness and partial filters against the source. Coupon code is unique globally. Active influencer coupons have unique owner. Each present group or payment ObjectId is unique on usage. Reserved and used influencer records are unique per customer across codes. Reserved and used records marked singleUse are unique per customer and coupon. firstOrder is unique per occupied customer. Historical rows without markers count toward limits. Approved reward and reversal types use unique type plus group reference regardless of status. Payout references are unique across influencer payouts. Keep the existing unique nonempty transaction idempotency key. Supporting indexes cover histories, filters and balances. There is no usage TTL.
5. Roll out all backend processes and payment maintenance before enabling campaigns in the frontend. Avoid mixed versions processing outstanding coupon orders. If rollout fails, deactivate new reservations and keep a compatible backend processing open settlements and cancellations. Check counts and monetary totals before rollback.
6. [Node startup](../../backend/index.js) runs recovery at startup and every `JAWWAL_PAY_MAINTENANCE_INTERVAL_MS` (default 120000 ms, keep positive). Each pass calls `recoverPaidPendingPayments`, `reconcileUnknownPayments`, `releaseExpiredJawwalReservations` and `releaseTerminalCouponReservations` with a limit of 100. Functions-only hosting does not start this timer. Ensure an existing scheduled runner calls the same functions if necessary. Monitor stuck paid, unknown and overdue reservations, terminal payments without release, and errors. Compare late provider settlements to the ledger and query affected payment IDs through the existing owner-scoped flow. Terminal payments are not polled indefinitely. Never free unknown payments by age alone.

## Verification

Run `node --test` in `backend`. The isolated suite is opt-in. It starts a temporary loopback replica set, uses a new database, mocks the Jawwal provider and binds an ephemeral HTTP port. It does not use an application database URI. In a development checkout, install the optional test helper if absent and point to an existing local MongoDB binary.

```powershell
npm.cmd install --no-save --package-lock=false --ignore-scripts mongodb-memory-server-core@10.4.3
$env:MONGOMS_SYSTEM_BINARY = 'C:\tools\mongodb\bin\mongod.exe'
$env:TEST_COUPONS = '1'
node --test tests/couponIntegration.test.js
```

For browser acceptance, verify mobile and desktop quote replacement, remove, invalid code, address change, wallet shortfall, Jawwal retry and reload. Check admin link, suspension, code rotation, history, duplicate receipts and a partial payout. Confirm the user dashboard has no customer contact information. Compare merchant and driver values with the same basket without a coupon. Verify both profit reports, wallet history and audit after cancellation and delivery. Use test accounts and a simulated provider throughout.
