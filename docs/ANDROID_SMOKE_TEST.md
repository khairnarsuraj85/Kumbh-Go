# Android install and smoke-test checklist

Audit follow-up: 2026-10-17; parking reservation implementation update: 2026-10-28. This is a manual checklist for the existing visitor and partner apps. It does not create production records or treat a UI state as a payment, confirmed booking, or live provider result.

## Current device and APK status

- `adb devices -l` was run from this workspace. It returned `List of devices attached` with no devices below it. No install or live-device check has been performed.
- Visitor APK: `KumbhGo/android/app/build/outputs/apk/debug/app-debug.apk` (`com.kumbhgo`).
- Partner APK: `KumbhGoPartner/android/app/build/outputs/apk/debug/app-debug.apk` (`com.kumbhgopartner`).
- These are debug builds. React Native debug builds load JavaScript from Metro; start Metro for the app under test. The two apps both use Metro port 8081, so test one app at a time. The partner APK timestamp was 2026-10-03 and visitor APK timestamp was 2026-10-17; these artifacts predate the restaurant-order source changes and do not contain this implementation. Neither APK was installed because no device is connected.

## Install and launch

From PowerShell at the repository root, connect and unlock one Android device or start an emulator, then run:

```powershell
adb devices -l
adb install -r "C:\Users\khair\Documents\Kumbh-Go\KumbhGo\android\app\build\outputs\apk\debug\app-debug.apk"
adb install -r "C:\Users\khair\Documents\Kumbh-Go\KumbhGoPartner\android\app\build\outputs\apk\debug\app-debug.apk"
```

Each install command should report `Success`. To launch either app:

```powershell
adb shell monkey -p com.kumbhgo 1
adb shell monkey -p com.kumbhgopartner 1
```

For USB-connected debug testing, start Metro from the app being tested (`npm start`) and forward Metro and the local API ports:

```powershell
adb reverse tcp:8081 tcp:8081
adb reverse tcp:5000 tcp:5000
```

The app's configured API origin must be `http://127.0.0.1:5000` for the API reverse to work. Set `KUMBHGO_API_URL` to that origin and run `npm run configure` in each app directory before starting Metro. This rewrites that app's `src/core/config/public-config.ts`; record or back up the current file first if it contains local settings. For Wi-Fi testing without USB port forwarding, configure the computer's reachable LAN IP and allow the API port through the firewall. Do not use `localhost` or `10.0.2.2` as the API host on a physical phone.

For example, run in one terminal for the visitor app, then repeat with the partner directory after stopping the first Metro server:

```powershell
Set-Location "C:\Users\khair\Documents\Kumbh-Go\KumbhGo"
$env:KUMBHGO_API_URL = "http://127.0.0.1:5000"
npm run configure
npm start
```

Use one Metro server at a time: run the visitor app's server while checking the visitor app, stop it, then run the partner app's server while checking the partner app. The API must already be running with the intended development or staging configuration. Confirm `GET /api/v1/health` from the host before testing app flows. Do not expose a development API to a public network.

For launch diagnostics:

```powershell
adb logcat -c
adb logcat -s ReactNativeJS AndroidRuntime
```

## Visitor app checks

- [ ] Startup: app launches from a cold start without a red screen or crash; welcome screen, safe areas, and navigation render.
- [ ] Registration: create a dedicated test account using the configured test OTP channel. If OTP is not configured, record the blocker; do not guess a code or use a production user's account.
- [ ] Login and session: sign in with an authorized test account, close/reopen the app, verify the session restores, then sign out and verify protected screens require login.
- [ ] API connectivity: load home updates, search, and service directories. Confirm requests reach the configured API and errors are visible when the server is stopped. Empty results should stay empty; they must not appear as fabricated sample listings.
- [ ] Maps: configure a restricted Google Maps SDK key and rebuild the app as described in `GOOGLE_MAPS_SETUP.md`. Open Ghat Map, confirm Google tiles/attribution and valid API marker coordinates, test one-marker framing and callout/list directions, then disable network and confirm the timeout/list/external-map behavior. A debug build with no key must show the fallback without crashing. The map itself should not ask for location permission.
- [ ] Location permissions: open ride pickup, test allow, deny, and permanently deny. Confirm denied/blocked states offer manual coordinates and do not crash. With location enabled, verify the device location is used only after permission; do not submit a real ride request unless using a designated test backend/account.
- [ ] Discovery boundaries: inspect hotel, restaurant, parking, bus, and guide listings. A guide inquiry remains pending until partner confirmation; bus schedule data is not live tracking. Hotel and parking requests do not take payment through their booking flow.
- [ ] Restaurant pickup order (after migrations through `b47c3a9d105e` are applied to the test API): choose available menu items, submit, verify server-returned prices/status, retry the same request after a simulated timeout without duplicate orders, and cancel only while pending. Confirm pickup wording and the selected payment method.
- [ ] Restaurant online payment (Razorpay test mode only): after the restaurant accepts the order, start checkout; verify server amount/order/account mapping, success and cancel/failure paths, then verify callback and webhook reconciliation. Test a paid-order cancellation and confirm refund/Route reversal remains pending until provider confirmation. Follow [PAYMENTS_SETUP.md](PAYMENTS_SETUP.md); never use production customer or payment data for this checklist.
- [ ] Profile: verify profile, saved places, bookings, and notification list/read against the test account. Native push delivery is not available in the apps yet.

## Partner app checks

- [ ] Startup and login: app opens without a red screen. Use an authorized test partner account and verify session restore/logout. A development preview account is local-only and does not verify API connectivity.
- [ ] Partner type catalog: load `/partners/catalog` and confirm all existing categories remain available: `HOTEL`, `RESTAURANT`, `AUTO_RICKSHAW`, `CAB`, `PARKING`, `BUS`, `TOUR_GUIDE`, and `OTHER`.
- [ ] Onboarding: use a dedicated test account to complete one supported partner type at a time, save the profile, upload only non-sensitive test documents/photos, and verify submission/verification status from the API. Do not claim approval based on the client screen alone.
- [ ] Profile management: edit and reload the test profile, verify changes persist, and confirm one partner cannot read or edit another partner's business.
- [ ] Type-specific services: check hotel room/availability, restaurant menu, parking availability, transport operations, bus routes/vehicles/trips, and guide tours/availability for the corresponding test account. Do not create real inventory or trip data on production.
- [ ] Parking reservations: with a dedicated test listing and booking, verify the partner list shows only parking bookings and that confirm, decline, completion, and cancellation persist through the existing business booking status route.
- [ ] Bookings and notifications: verify only records returned for the signed-in partner appear. Status changes must persist on the API; the development preview's sample notification is not live delivery.
- [ ] Subscription: inspect the API-backed trial/access/subscription state. With configured test products and test accounts, exercise native purchase, restore, server verification, renewal/cancel/expiry notifications, and access gating. Never test by changing a shared or production subscription.
- [ ] Restaurant orders (after migrations through `b47c3a9d105e` are applied): submit a visitor pickup request, verify it appears only for the restaurant owner, then accept, prepare, mark ready and mark picked up. Verify invalid transitions and cross-business access are rejected and pending customer cancellation works. Test pay-at-pickup separately from online checkout; checkout is available only after restaurant acceptance and must rely on provider-confirmed status.

## End-to-end evidence to capture

Record the date, device/emulator model and Android version, app version, API environment (development/staging), API origin without secrets, account type, steps passed/failed, relevant sanitized `adb logcat` output, and API request IDs. Use test accounts and restore any edited test profile/inventory after the run. Do not include OTPs, tokens, private documents, or personal data in the report.

| App / flow | Result | Notes / request ID |
|---|---|---|
| Visitor startup, auth, API, map, location, profile | Not run | No ADB device connected during this audit follow-up. |
| Partner startup, auth, catalog, onboarding, profile, subscription | Not run | No ADB device connected during this audit follow-up. |

## Incomplete feature dependencies

- Parking reservation management uses the existing owner-checked business booking list and status routes. The partner screen filters those records to `service_type=parking`; staging verification is still outstanding. Parking bookings do not include a payment or guaranteed occupancy feed.
- Restaurant pickup orders and Razorpay Route checkout/refunds exist in local code. Apply the reviewed migration chain through `b47c3a9d105e` to a dedicated test database before exercising these flows. Online checkout requires Razorpay Route enablement, an approved linked restaurant account, server secrets and webhook setup; it fails closed when unavailable. The order system has no inventory reservation or delivery. Verify the lifecycle and provider reconciliation in staging before production traffic.
- Partner subscriptions use native Google Play/App Store billing and backend verification in local code; Razorpay is not used for these subscriptions. Store products, credentials, notification endpoints, migrations, and store sandbox/device verification remain external prerequisites. See [PAYMENTS_SETUP.md](PAYMENTS_SETUP.md); an unverified local selection or client callback is not proof of a charge.
- Mobile push registration is closest to existing backend support: `PUT/DELETE /notifications/device` accepts Expo push tokens, and the backend queues deliveries for its Expo sender. However, both apps are bare React Native CLI apps with no Expo Notifications or Firebase Messaging package, no token permission/refresh flow, and no device-token registration. Delivery also needs Expo project/device credentials (`EXPO_ACCESS_TOKEN`) and an operational worker (`flask deliver-notifications`). Selecting Expo modules versus native FCM/APNs changes native dependencies and provider setup, so there is not enough architecture/configuration in the repository to implement this safely without choosing an unsupported provider. Keep push registration unimplemented until that choice and credentials are supplied.

The next highest-priority action remains running this checklist on a connected device against a configured staging API. See [FEATURE_MAP.md](FEATURE_MAP.md), [API_MAP.md](API_MAP.md), and [BUG_REPORT.md](BUG_REPORT.md).

## Parking reservation implementation follow-up (2026-10-28)

- The partner parking screen now reads the existing owner-checked business booking list, filters to `service_type=parking`, and applies only the status transitions accepted by the existing API.
- The parking dashboard counts only API-returned parking bookings. Development preview records are not shown as real reservations.
- Partner typecheck passed, the focused reservation screen test passed, and the existing backend parking inventory/booking lifecycle tests passed. A new backend test covers listing, ownership denial, and partner confirmation for a parking booking.
- `adb devices -l` still returns no connected device in this environment. The changed screens have not been exercised against a live/staging API on hardware.
