# Architectural Decisions and Verified Observations

The repository has no formal ADR history in the inspected root. This document distinguishes explicit implementation facts from inferred observations; it does not invent the original motivation.

## Verified implementation choices

| ID | Choice | Evidence | Reason / consequence |
|---|---|---|---|
| V-01 | Separate Next.js frontend and Express API packages | `frontend/package.json`, `backend/package.json`, `frontend/next.config.ts` | Reason undocumented. Separate development/build commands; browser API calls use a rewrite. |
| V-02 | MongoDB/Mongoose persistence | `backend/config/db.js`, model files | Reason undocumented. Data shape/constraints are model-driven; operations needing atomic multi-document changes use transactions. |
| V-03 | Cookie-based JWT sessions with refresh-token family records | `config/cookies.js`, `utils/token.js`, `models/refreshToken.model.js` | Reason undocumented. Auth requires valid access cookie and active family record; refresh replay handling is implemented in auth controller. |
| V-04 | Multi-store checkout uses an OrderGroup with child Orders | `models/OrderGroup.model.js`, `services/order.service.js` | Reason undocumented. Shared payment/address/fee coexist with Store-specific fulfillment and delivery plans. |
| V-05 | Delivery plans are snapshotted on Order and progressed by leg/task | `models/order.model.js`, `services/deliveryTask.*` | Reason undocumented. State transitions and task location snapshots require coordinated updates. |
| V-06 | User wallet separates store-credit and withdrawable balances | `models/Wallet.js`, `services/walletService.js` | Reason undocumented. Checkout draws store credit before withdrawable funds and refunds retain source allocation. |
| V-07 | Images are uploaded from memory to Cloudinary | `middleware/upload.js`, `middleware/uploadToCloudinary.js` | Reason undocumented. Routes are multipart and rely on external configuration. |

## Inferred observations (not claimed as historical intent)

- The service layer is intended in practice to own multi-model business operations; some controllers still contain query/eligibility logic.
- OrderGroup/Order and delivery snapshots appear designed to preserve checkout-time values and route facts. This is inferred from embedded fields and validation, not a documented design rationale.
- WalletIdempotency provides operation-level request de-duplication, but only selected operations invoke it.

## Deferred / unverified

Why these choices were made, planned migrations, deployment architecture, real-world provider contracts, and whether current delivery/fee defaults are formally approved are UNKNOWN.
