# Testing and Deployment Evidence

## Tests and checks found

- Use `npm test` in `backend/` only with an authorized isolated test database. [Atomic flow tests](../../backend/tests/e2eAtomicFlows.test.js) drop the target database. Isolated checks include `node --test tests/merchant-application.test.js tests/store-availability.test.js tests/store-payout-accounts.test.js tests/variant-patch.test.js` with a test-only JWT secret. The variant PATCH tests cover stock comparison and compare-at price changes with an isolated controller and schema harness. See the [variant PATCH tests](../../backend/tests/variant-patch.test.js).
- Frontend manifest declares `npm run lint` (`eslint`) and `npm run build` (`next build`), but no `test` script.
- Frontend contains individual `.test.mjs` files in feature folders; they are not attached to an npm test script. Use Node's test runner with explicit paths when changing those modules. Merchant order screen coverage includes [`orderListParams.test.mjs`](../../frontend/features/merchant/components/orderListParams.test.mjs) (filters/pagination/`status=open`), [`merchantOrderDisplay.test.mjs`](../../frontend/features/merchant/components/merchantOrderDisplay.test.mjs) (seller delivery section/summary expose no customer phone or payment status, restaurant actions by status, item-apology gating), and [`merchantOrderPolling.test.mjs`](../../frontend/features/merchant/queries/merchantOrderPolling.test.mjs) (15s intervals, hidden-tab pause, terminal-detail stop). Wallet/store-detail coverage adds [`merchantWalletDisplay.test.mjs`](../../frontend/features/merchant/components/merchantWalletDisplay.test.mjs), [`merchantPayoutAccounts.test.mjs`](../../frontend/features/merchant/components/merchantPayoutAccounts.test.mjs) (legacy account review and validation), and [`merchantStoreDisplay.test.mjs`](../../frontend/features/merchant/components/merchantStoreDisplay.test.mjs) (address normalization and section validation). Backend order coverage includes [`order-open-filter.test.js`](../../backend/tests/order-open-filter.test.js) and [`order-seller-contact-privacy.test.js`](../../backend/tests/order-seller-contact-privacy.test.js) via `npm test` in `backend/`. [`merchantSession.test.mjs`](../../frontend/features/auth/utils/merchantSession.test.mjs) transpiles and executes the actual proxy/auth helper/coreApi/provider/login source with isolated HTTP and hook harnesses; it covers safe destinations, eligibility, one shared browser refresh, replayed startup effects and navigate-away recovery. It does not replace a real authenticated browser smoke test.
- No CI workflow, deployment manifest, Dockerfile, or infrastructure configuration was found in the inspected root/source inventory. Deployment target, environment, monitoring and rollback procedure are UNKNOWN.

## Safe verification

For code changes, first run the focused existing test file or lint selector that covers the touched module. For backend changes, ensure a replica-set MongoDB is available for transaction-dependent behavior. Then run the applicable package build/lint or broader suite if the focused check indicates integration risk.

Documentation-only changes do not need an application build. Validate internal links, source paths, documentation/source scope, and `git diff --check`; do not claim application tests passed if they were not run.

## Background and scheduled work

No job runner, scheduler, queue consumer, or background worker entry point was found. OTP expiry uses MongoDB TTL fields; this is database-managed expiry rather than a project scheduler.
