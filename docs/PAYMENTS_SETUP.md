# Payment integration setup

The payment implementation is present in local code. It is **not live-ready** until the required database migration, provider accounts, store products, secrets and sandbox/device journeys are completed.

## Restaurant pickup orders: Razorpay Route

The visitor selects either payment at pickup or online payment. Online checkout becomes available only after the restaurant accepts the order. The API creates the Razorpay Order and Route transfer from server-owned menu totals. The full order amount is routed to that restaurant's linked account; this implementation does not calculate or retain a platform commission. The server verifies the checkout signature and separately checks the Razorpay payment amount, order and captured state. Signed, deduplicated webhooks update payment/refund states. Online orders are capped at INR 25,00,000 to match Razorpay's published India transaction cap; a merchant account can have a lower limit. `PaymentTransaction.amount_minor` uses a 64-bit database column because it stores paise.

Cancelling a paid order requests a full refund with Route transfer reversal. Each refund request has its own persisted provider idempotency key and attempt record. A timeout or uncertain response leaves the refund pending; retries reuse that same key. Only a verified `refund.failed` event marks an attempt failed and permits a new keyed attempt. An administrator can retry a pending or failed refund for a cancelled/rejected order with `POST /api/v1/admin/orders/{order_id}/refund/retry`. The order remains cancelled while the refund state is shown as pending, failed or refunded; do not treat cancellation as proof of settlement.

Setup:

1. Enable Razorpay Route on the merchant account and complete restaurant linked-account onboarding/KYC in Razorpay. Do not assign an account until Razorpay has approved it.
2. Apply the backend migration chain through `b47c3a9d105e` to a staging database. The migration has not been run from this workspace.
3. Set `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` and a separate `RAZORPAY_WEBHOOK_SECRET` in the API's secret store. Use test-mode credentials first. The key ID is returned to the native checkout; the key secret must remain server-side.
4. For each approved restaurant, an admin links the provider account using:

   ```http
   PUT /api/v1/admin/partners/{partner_profile_id}/razorpay-account
   Authorization: Bearer {admin_access_token}
   Content-Type: application/json

   {"linked_account_id":"acc_..."}
   ```

   The ID must be a real Route linked account from the same Razorpay environment as the API credentials. Until it is mapped, online checkout fails closed.
5. Configure a Razorpay webhook at `POST /api/v1/webhooks/razorpay` with the same webhook secret and relevant events: `payment.captured`, `payment.failed`, `order.paid`, `refund.created`, `refund.processed`, and `refund.failed`. The endpoint verifies the HMAC against the raw request body and deduplicates with `x-razorpay-event-id`.
6. Test accepted and declined orders, checkout cancellation/retry, duplicate/out-of-order payment and refund webhooks, captured-payment verification, a refund timeout followed by same-key retry, confirmed refund failure followed by an admin retry, and Route reversal in Razorpay test mode. Verify that Route transfers go to the intended linked account.

## Partner subscriptions: Google Play and App Store

Subscriptions unlock partner app functionality, so the partner app uses native store billing. Google Play and Apple require their billing systems for in-app digital features/subscriptions in the ordinary store-distributed flow; Razorpay is not used for these subscription buttons. The current backend's 10-day partner approval trial remains a KumbhGo trial; it is not a store introductory-offer configuration.

Create the subscription products before enabling checkout:

- Google Play package: `com.kumbhgopartner`; product ID: `partner_monthly`.
- App Store bundle: `com.kumbhgo.partner`; product ID: `com.kumbhgo.partner.monthly`.

Configure the product as a monthly auto-renewing subscription and choose the actual regional prices in Play Console/App Store Connect. The app reads and displays the localized store price; the API's old `INR 499` plan value is not used to represent the final store price. If a store product is missing, checkout stays unavailable.

API setup:

- `STORE_ACCOUNT_ID_SECRET`: long random server secret used to produce the Google obfuscated account identifier. Do not rotate it without considering active purchase verification.
- `GOOGLE_PLAY_SERVICE_ACCOUNT_JSON`: service-account JSON with Google Play Developer API access to the partner app. The server reads and acknowledges verified subscriptions before granting access.
- `GOOGLE_PLAY_PACKAGE_NAME` and `GOOGLE_PLAY_PRODUCT_ID`: must exactly match Play Console.
- `APPLE_ROOT_CERTIFICATES_PATH`: path to the official Apple root certificate file or a directory containing the trusted Apple root certificates.
- `APPLE_PARTNER_BUNDLE_ID`, `APPLE_PARTNER_PRODUCT_ID`, and production `APPLE_APP_ID`: must match the App Store Connect app. Production verification requires the numeric Apple app ID.
- Keep credentials and certificates in deployment secret storage; never add them to mobile `.env` files or source control.

Notification setup:

- Configure App Store Server Notifications V2 to `POST /api/v1/webhooks/apple-store`. The API verifies Apple's signed notification, transaction and renewal data, applies notifications in increasing `signedDate` order, and honors verified Billing Grace Period expiry while refusing service after expiration/revocation.
- Configure Google Play Real-time Developer Notifications to a Pub/Sub topic and an authenticated push subscription targeting `POST /api/v1/webhooks/google-play`. Set `GOOGLE_PUBSUB_AUDIENCE` to the exact push URL and `GOOGLE_PUBSUB_SERVICE_ACCOUNT_EMAIL` to the OIDC service identity used by Pub/Sub.
- The app submits the platform purchase token/JWS to the authenticated verification route. The server checks the store response, product and account binding before the client finalizes the native transaction; Google Play subscriptions are acknowledged server-side after verification. Raw store tokens are not persisted; the API stores a SHA-256 token hash and verified transaction identifiers.
- Verify new purchase, restore on another device, billing retry, grace-period entry/expiry, canceled renewal, expired/refunded purchase, account mismatch, duplicate and out-of-order notifications in each store's sandbox/test track.

## Store and policy references

- [Apple App Review Guidelines, 3.1.1 and 3.1.3(e)](https://developer.apple.com/app-store/review/guidelines/)
- [Google Play payments policy](https://support.google.com/googleplay/android-developer/answer/9858738?hl=en)
- [Google Play India alternative billing program requirements](https://support.google.com/googleplay/android-developer/answer/13306652?hl=en)
- [Razorpay server-side order creation and signature verification](https://razorpay.com/docs/server-integration/python/test-app/)
- [Razorpay Route transfers and reversals](https://razorpay.com/route/)
- [Razorpay refund webhook events](https://tfs.np.razorpay.in/docs/webhooks/refunds)
- [Razorpay India transaction cap](https://razorpay.com/terms/)
- [App Store Server notification subscription status](https://developer.apple.com/documentation/appstoreservernotifications/status?changes=_5)
- [App Store Server renewal payload and grace-period expiry](https://developer.apple.com/documentation/appstoreservernotifications/jwsrenewalinfodecodedpayload?changes=_4)
- [React Native IAP / OpenIAP setup and lifecycle](https://www.openiap.dev/docs/setup/react-native)

## Not verified here

No provider credentials, store catalog products, linked accounts or connected staging backend were available. No database migration, Razorpay transaction, store sandbox purchase, refund, Route settlement, device checkout or app-store review was run. Treat this as an implementation requiring staging verification, not a production payment sign-off.
