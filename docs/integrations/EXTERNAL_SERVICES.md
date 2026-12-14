# External Services and Storage

| Integration | Verified usage | Configuration / boundaries |
|---|---|---|
| MongoDB | Mongoose connection from `backend/config/db.js`; transactions used by checkout, wallet, and delivery workflows | `DB_URL` or `MONGODB_URI`, fallback local URI. Transaction support requires a replica set/sharded cluster for workflows that call `withTransaction`. No production topology verified. |
| Cloudinary | Product/variant images and deposit proof images are uploaded; Cloudinary deletion helper handles product assets | `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`; upload code uses secure URLs. Multer memory storage and Sharp metadata checks run before upload. |
| SMS endpoint | Phone verification and OTP recovery send SMS through configurable HTTP endpoint | `HI_FIVE_LINK` or `SMS_PROVIDER_LINK`; optional `HI_FIVE_API_KEY` or `SMS_API_KEY`. Development without link logs OTP message locally; production returns configuration error. Endpoint contract is configuration-dependent. |

| Jawwal Pay | Direct checkout payment lifecycle, OTP confirmation, paid-status verification, cancellation, reconciliation and paid-but-unsettled recovery | `JAWAL_PAY_BASE_URL`, `JAWAL_PAY_AUTH_MODE`, `JAWAL_PAY_USERNAME`, `JAWAL_PAY_PASSWORD`, `JAWAL_PAY_PRIVATE_KEY`, and `JAWAL_PAY_REQUEST_TIMEOUT`. Legacy `JAWWAL_PAY_*` and `JAWALPAY_*` base-variable aliases remain recognized in provider code. No provider refund endpoint is used. |
| WhatsApp | Hardcoded `wa.me` link in frontend returns page | Static UI link only; not a backend integration or implemented return workflow. |

Secrets are intentionally not documented. Do not inspect, copy, or commit local `.env` values. Active configuration reading is in [`backend/config/`](../../backend/config/) and [`backend/utils/`](../../backend/utils/).
