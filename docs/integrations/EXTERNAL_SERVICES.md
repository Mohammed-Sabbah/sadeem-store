# External Services and Storage

| Integration | Verified usage | Configuration / boundaries |
|---|---|---|
| MongoDB | Mongoose connection from `backend/config/db.js`; transactions used by checkout, wallet, and delivery workflows | `DB_URL` or `MONGODB_URI`, fallback local URI. Transaction support requires a replica set/sharded cluster for workflows that call `withTransaction`. No production topology verified. |
| Cloudinary | Product/variant images and deposit proof images are uploaded; Cloudinary deletion helper handles product assets | `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`; upload code uses secure URLs. Multer memory storage and Sharp metadata checks run before upload. |
| SMS endpoint (Hi5SMS) | Phone verification, OTP recovery, and driver onboarding SMS via Hi5SMS (`backend/utils/sms.js`) | `HI_FIVE_LINK` (defaults to `https://hi5sms.com/api.php` when `apiKey` is set) or `SMS_PROVIDER_LINK`; auth via `HI_FIVE_API_KEY`/`SMS_API_KEY`; `HI_FIVE_SENDER`/`SMS_SENDER` required for sending. Uses `GET ?comm=sendsms` & `?comm=chk_balance` (parsing Hi5SMS text error codes `-100`, `-110`, `-113`, `-114`, `-115`, `-116`, `-2`, `-999`, `u`), plus `POST /office/get_archive` and `/office/messagedetails` JSON endpoints. Development without `apiLink`/`apiKey` logs OTP message locally; production or incomplete config returns specific Arabic error messages. |

| Jawwal Pay | Direct checkout payment lifecycle, OTP confirmation, paid-status verification, cancellation, reconciliation and paid-but-unsettled recovery | `JAWAL_PAY_BASE_URL`, `JAWAL_PAY_AUTH_MODE`, `JAWAL_PAY_USERNAME`, `JAWAL_PAY_PASSWORD`, `JAWAL_PAY_PRIVATE_KEY`, and `JAWAL_PAY_REQUEST_TIMEOUT`. Legacy `JAWWAL_PAY_*` and `JAWALPAY_*` base-variable aliases remain recognized in provider code. No provider refund endpoint is used. |
| Management phone (`tel:`) | Optional `tel:` contact links in frontend footer, policy/returns, wallet, order-success, store drawer, and merchant approval screens | Configured via `NEXT_PUBLIC_ADMIN_PHONE` (`NEXT_PUBLIC_SUPPORT_PHONE` fallback) in `frontend/shared/config/contact.ts`. Customer WhatsApp links are removed/not used. |

Secrets are intentionally not documented. Do not inspect, copy, or commit local `.env` values. Active configuration reading is in [`backend/config/`](../../backend/config/) and [`backend/utils/`](../../backend/utils/).
