# Development Setup

## Packages and scripts

This repository contains independent `backend/` and `frontend/` npm packages, each with a lockfile.

```powershell
Set-Location backend
npm ci
npm run dev
```

In another terminal:

```powershell
Set-Location frontend
npm ci
npm run dev
```

Backend defaults to port 5000 and frontend to Next.js's default port 3000. Frontend rewrites `/api/*` to `BACKEND_URL`, falling back to `NEXT_PUBLIC_API_URL`. Only development defaults to `http://localhost:5000`. For a local production build set `BACKEND_URL=http://localhost:5000` in the ignored `frontend/.env.local` before running `npm run build`. Configure the deployed backend origin separately for a deployment build. See [Next configuration](../../frontend/next.config.ts).

## Configuration

- Backend requires `JWT_SECRET` (minimum 32 characters, non-placeholder). Database URI uses `DB_URL`, then `MONGODB_URI`, then local `mongodb://127.0.0.1:27017/sadeem_db`.
- `PLATFORM_COMMISSION_RATE` sets the general Store commission percentage (0–100; defaults to 7 when unset). `RESTAURANT_COMMISSION_RATE` is required for restaurant Stores and must be 0–100; restaurants never inherit a general Store rate or a hardcoded default, and a configured `0` is retained. Existing deployments may continue using `PLATFORM_COMMISSION_PERCENTAGE` as a legacy fallback for general Stores when `PLATFORM_COMMISSION_RATE` is unset. Existing order snapshots retain their saved rate for settlement, cancellations, and refunds.
- Delivery fee numbers can be configured with `STORE_RATE_PER_KM` (2), `MIN_FEE` (8), `MAX_FEE` (60), `STORE_FEE` (3), `MAX_RESTAURANT_DISTANCE_KM` (25), and `RESTAURANT_RATE_PER_KM` (3). Values default as shown when unset and must be finite, non-negative numbers; `MIN_FEE` cannot exceed `MAX_FEE`.
- Production CORS requires `FRONTEND_URL` or comma-separated `CORS_ALLOWED_ORIGINS`. Outside production, when both are unset, it allows `http://localhost:3000` and `http://127.0.0.1:3000`. `TRUST_PROXY` may be configured.
- Cloudinary and SMS variable names are listed in [external services](../integrations/EXTERNAL_SERVICES.md).
- Jawwal Pay uses `JAWAL_PAY_AUTH_MODE` (`BASIC` or `OAUTH2`) plus the matching credentials/private key variables listed in [external services](../integrations/EXTERNAL_SERVICES.md). `JAWAL_PAY_PAYMENT_GATEWAY_USERNAME` is optional and is the only backend-configured gateway account override.
- Frontend template `frontend/.env.example` contains local `NEXT_PUBLIC_API_URL`, `BACKEND_URL`, `NEXT_PUBLIC_ADMIN_PHONE` (management contact `tel:` number read by `frontend/shared/config/contact.ts`, with `NEXT_PUBLIC_SUPPORT_PHONE` recognized as legacy fallback), and `NEXT_PUBLIC_SITE_URL`.
- `backend/.env.example` contains the checked-in backend environment template. Do not use any existing local `.env` as a template without review.

## Important operational caveats

`backend/index.js` logs a warning and continues listening if MongoDB connection fails. A listening port therefore does not prove database readiness. Checkout and several financial/delivery paths require MongoDB transaction support; run against a replica set or compatible cluster when exercising those flows.

Node/npm minimum versions are not declared in package `engines` or a version file; exact supported runtime is UNKNOWN. Package manifest versions: Express `^4.21.2`, Mongoose `^8.12.1`, Next `16.1.6`, React `19.2.3`, TypeScript `^5`, Tailwind `^4`.
