# Sadeem

Sadeem is a multi-store marketplace with a Next.js web client and an Express/Mongoose API. The source code is the authority for current behavior; earlier product notes and examples may describe plans or superseded behavior.

## Project map

- [`frontend/`](frontend/) — Next.js App Router application.
- [`backend/`](backend/) — Express API, MongoDB models, domain services, and route registration.
- [`docs/README.md`](docs/README.md) — implementation-based project knowledge base and navigation.
- [`AGENTS.md`](AGENTS.md) — short instructions for AI coding agents.
- [`backend/docs/API_DOCS.md`](backend/docs/API_DOCS.md) — retained legacy API draft; consult the route-derived API reference linked from the knowledge base instead.

## Local development

Install dependencies separately in `backend/` and `frontend/` using their lockfiles. Start the API with `npm run dev` in `backend/` (default port 5000) and the web app with `npm run dev` in `frontend/` (default port 3000). The frontend proxies `/api/*` to `BACKEND_URL` or `NEXT_PUBLIC_API_URL`, falling back to `http://localhost:5000`.

The backend requires a configured `JWT_SECRET` of at least 32 characters. Database, CORS, image-storage, and SMS settings are read from the backend process environment; consult the implementation and [development setup](docs/development/DEVELOPMENT_SETUP.md) for variable names. Do not copy secrets into source control.

## Current implementation boundaries

- Checkout accepts `wallet` and `jawwalpay` payment methods (`jawwalpay` requires OTP confirmation via `/api/orders/jawwal-pay/payments/:paymentId/confirm` before settlement, store notification, and delivery).
- Orders are split into one `Order` per store under an `OrderGroup`; delivery is planned by the API.
- Backend customer returns/exchanges are not implemented. A frontend returns-information page is not evidence of an operational return workflow.
- Delivery fees are computed by the backend from locations and store count; some frontend summaries still display a fixed amount.

See the [system overview](docs/architecture/SYSTEM_OVERVIEW.md) and [known issues](docs/maintenance/KNOWN_ISSUES.md) before relying on old product descriptions.
