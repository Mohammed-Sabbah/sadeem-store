# Technical Debt and Maintainability Risks

## Confirmed maintainability concerns

- **Contract drift:** Frontend wallet services call paths absent from backend (`/api/wallet/user/transactions`, `/api/wallet/transactions/:id/cancel`); backend exposes `/api/transactions/user` and `/api/transactions/:id/cancel`. Compare [`wallet.service.ts`](../../frontend/features/wallet/services/wallet.service.ts) to [`transactions.route.js`](../../backend/routes/transactions.route.js). This can break user transaction history/cancellation.
- **Monolithic domain services:** `order.service.js` and `deliveryTask.service.js` contain broad multi-stage workflows. New changes have high regression surface despite extracted progression/earnings helpers.
- **Duplicate pricing presentation:** The frontend has fixed delivery-fee summaries in cart/orders/tracking, while the API owns dynamic fee calculation. Multiple presentation surfaces can disagree.
- **Financial default duplication:** Commission percentage default is present in both schema and service with different values. Effective service fallback and persisted schema default can diverge depending on creation path.
- **Inconsistent transaction helper usage:** Some operations call `config/db.withMongoTransaction`, which may rerun callback without a session when transaction support is unavailable; others directly require `session.withTransaction`. Atomicity assumptions are not uniform.
- **Model reference mismatch:** `OrderGroup.walletTransactionId` references nonexistent model name `WalletTransaction`; registered transaction model is named `Transaction`. Field is unused in current code.
- **Undeclared wallet balance field:** `Wallet` has a `pre('save')` hook assigning `balance` although schema defines only the `totalBalance` virtual and split balances; user creation also supplies an extra `balance`. Review before using a stored aggregate field.
- **Backend test gap:** No backend test files were found although package test script targets them. Complex transaction, cancellation and finance invariants are not represented in visible tests.

## Potential improvement opportunities (not a rewrite recommendation)

- Centralize fee/default configuration after product decision; ensure all client displays use authoritative checkout values.
- Add contract tests that compare frontend service endpoints to mounted routes and exercise response payloads.
- Add backend integration tests against a replica-set test database for atomic checkout, partial refunds, task retries, and balance idempotency.
- Document readiness, deployment variables and production rollout once actual infrastructure is available.
- Consider shrinking/categorizing delivery/order services only when a behavior change or testability need justifies it.

No source changes or refactors are proposed by this debt inventory.
