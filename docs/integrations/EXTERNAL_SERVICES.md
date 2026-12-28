# External Services and Storage

## Vercel Web Analytics and Speed Insights

Web Analytics uses default page view tracking. Speed Insights uses the [default 100% event sample rate](https://vercel.com/docs/speed-insights/package#samplerate). Review usage against the team's quota before reducing the sample rate.

The [root layout](../../frontend/app/layout.tsx) mounts [both clients](../../frontend/components/VercelMetrics.tsx) only when Vercel sets `VERCEL_ENV=production`. Enable each tool in the Vercel project dashboard and redeploy. The event URL filter removes queries and fragments and masks private product and driver task IDs. Public store and product paths remain distinguishable. Dashboard activation and live data collection are unverified.

## Order SMS

Run the persistent [Node entry point](../../backend/index.js) with the existing [Hi5SMS configuration](../../backend/utils/sms.js). The [Netlify HTTP handler](../../backend/netlify/functions/api.js) requires a separate running worker for dispatch. The [order SMS service](../../backend/services/orderSms.service.js) polls every three seconds. The service reads `ORDER_ADMIN_PHONE` at module load for the single admin destination. Seller and admin SMS include [order timing](../business/SCHEDULED_ORDERS.md). An unset or blank value defaults to `0566487087`. An invalid configured number skips the admin SMS. Sellers require an active account, a verified mobile number and current ownership of an active approved store. Missing credentials fail the job without logging customer or order text. Long messages use the full text. Provider length limits and billing are unverified.

The worker claims each queued job atomically. Provider acceptance records `accepted`, an explicit rejection records `failed`, and an ineligible recipient records `skipped`. Unconfirmed sends, including jobs stuck in `sending` for five minutes after interruption, become `unknown`. Check provider records before considering any manual resend. The worker never automatically repeats a submission. Acceptance is distinct from handset delivery.

## Web Push

Use a production HTTPS frontend and a continuously running [Node server](../../backend/index.js). Generate a stable key pair once using the installed web-push CLI (`npx --no-install web-push generate-vapid-keys` in backend). Configure `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` and `VAPID_SUBJECT` (a monitored mailto: URL or HTTPS contact) in the backend environment. Keep the private key outside source control. Missing or invalid [configuration](../../backend/config/push.js) disables push. Deployment configuration is unverified.

The [dispatcher](../../backend/services/push.service.js) polls every three seconds, claims a committed job for 60 seconds, checks the active account, matching role, session family and seller eligibility where applicable, and discards expired subscriptions on 404/410. It attempts delivery up to four times within five minutes, skipping completed devices on normal retries. A crash after provider acceptance can cause repeat delivery. Device receipt and sound depend on the OS, user permission and connectivity. The [client](../../frontend/features/notifications/services/pushLifecycle.ts) releases subscriptions on logout or account change. Use [device settings](../../frontend/features/notifications/components/PushSettings.tsx) in the merchant dashboard, driver portal or customer account. The provider receives a push with generic text and routing identifiers. The notification may appear on the lock screen. On iPhone use the Home Screen app.

| Integration | Verified usage | Configuration / boundaries |
|---|---|---|
| MongoDB | Mongoose connection from `backend/config/db.js`; transactions used by checkout, wallet, and delivery workflows | `DB_URL` or `MONGODB_URI`, fallback local URI. Transaction support requires a replica set/sharded cluster for workflows that call `withTransaction`. No production topology verified. |
| Cloudinary | Product/variant images, store logos and deposit proof images are uploaded; Cloudinary deletion helper handles product assets | `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`; upload code uses secure URLs. Multer memory storage and Sharp metadata checks run before upload. |
| SMS endpoint (Hi5SMS) | Phone verification, OTP recovery, and driver onboarding SMS via Hi5SMS (`backend/utils/sms.js`) | `HI_FIVE_LINK` (defaults to `https://hi5sms.com/api.php` when `apiKey` is set) or `SMS_PROVIDER_LINK`; auth via `HI_FIVE_API_KEY`/`SMS_API_KEY`; `HI_FIVE_SENDER`/`SMS_SENDER` required for sending; optional `HI_FIVE_TIMEOUT_MS`/`SMS_TIMEOUT_MS` (defaults to `25000` ms). Uses `GET ?comm=sendsms` & `?comm=chk_balance` (parsing Hi5SMS text error codes `-100`, `-110`, `-113`, `-114`, `-115`, `-116`, `-2`, `-999`, `u`), plus `POST /office/get_archive` and `/office/messagedetails` JSON endpoints. Development without `apiLink`/`apiKey` logs OTP message locally; production or incomplete config returns specific Arabic error messages. |
| Jawwal Pay | Direct checkout payment lifecycle, OTP confirmation, paid-status verification, cancellation, reconciliation and paid-but-unsettled recovery | `JAWAL_PAY_BASE_URL`, `JAWAL_PAY_AUTH_MODE`, `JAWAL_PAY_USERNAME`, `JAWAL_PAY_PASSWORD`, `JAWAL_PAY_PRIVATE_KEY`, and `JAWAL_PAY_REQUEST_TIMEOUT`. Legacy `JAWWAL_PAY_*` and `JAWALPAY_*` base-variable aliases remain recognized in provider code. No provider refund endpoint is used. |
| Management phone (`tel:` & Admin WhatsApp) | Optional `tel:` contact links across policy/footer/wallet/store screens and pre-filled Admin WhatsApp link (`getAdminWhatsAppHref`) for the 24h post-delivery exchange/return/compensation flow on `/orders` and `/returns` | Configured via `NEXT_PUBLIC_ADMIN_PHONE` (`NEXT_PUBLIC_SUPPORT_PHONE` fallback) in `frontend/shared/config/contact.ts`. Placeholder numbers are stripped so buttons fall back gracefully when unset. |

## Category images

The [admin service](../../frontend/features/admin/services/admin.service.ts) reuses the logo compressor. The [server](../../backend/middleware/uploadToCloudinary.js) fits images inside 512 × 512 without enlarging and uses WebP quality 85 or an eligible existing WebP. The [shared preview](../../frontend/components/ui/CategoryImage.tsx) uses a square crop and a neutral icon for absent or broken images. No title-based inference is used.

On replacement, clearing, deletion or a failed save, [cleanup](../../backend/services/cloudinary.service.js) only attempts deletion for a server-recorded ID under `categories/` matching the configured Cloudinary account. It checks categories, products, variants, store logos, order item snapshots and transaction proofs including soft-deleted records. Unmanaged URLs and referenced assets are retained. Cleanup is best effort and outside the database write. Failures are logged and there is no retry worker. Provider availability and production limits are unverified.

Run `node --test backend/tests/categoryImages.test.js` for validation and cleanup checks. Set `TEST_CATEGORY_IMAGES=1` for the [HTTP test](../../backend/tests/categoryImages.test.js) with mocked authentication and Cloudinary. It creates and removes a dedicated random database on 127.0.0.1:27017.

## Merchant image processing

The [merchant compressor](../../frontend/features/merchant/utils/imageCompressor.ts) attempts WebP before sending files. When browser encoding cannot reduce the upload, the [server](../../backend/middleware/uploadToCloudinary.js) handles the original. Products and variants fit inside 1600 × 1600 at quality 82 and logos inside 512 × 512 at 85, without enlarging. In-bounds WebP files up to 512 KiB can pass through without re-encoding if free of EXIF, XMP and IPTC. Larger in-bounds WebP files keep the smaller result. Deposit proof bytes bypass these transformations.

[Product display helpers](../../frontend/shared/lib/productImages.ts) request a small set of Cloudinary widths with automatic format and quality for recognized versioned URLs. Stored references stay unchanged. Account transformation permissions, actual savings and existing duplicate assets are UNKNOWN. Compare storage, bandwidth and transformations in the Cloudinary dashboard before and after rollout. No historical assets are rewritten.

Secrets are intentionally not documented. Do not inspect, copy, or commit local `.env` values. Active configuration reading is in [`backend/config/`](../../backend/config/) and [`backend/utils/`](../../backend/utils/).
