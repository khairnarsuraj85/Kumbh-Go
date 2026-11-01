# KumbhGo native app delivery

Work branch: `kumbh-mitra-main`. Starting commit: `33382c8`.
The three existing projects and native Android/iOS identifiers are preserved. The earlier end-to-end branch is a visual reference only.

## Start the shared API

From `KumbhGo API`:
```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
python -m flask --app run db upgrade
python run.py
```
Generate distinct random SECRET_KEY and JWT_SECRET_KEY values in the ignored .env. Local SQLite is supported; deployments require PostgreSQL, Redis and private Google Cloud Storage per the existing production guards.
Optional development-only catalog: `python -m flask --app run seed-demo`. All seeded records are explicitly demo data.

## Start either mobile app

Android prerequisites: Node.js 24, JDK 17, Android SDK platform/build tools 37 and NDK 27.1.12297006. Set ANDROID_HOME to the SDK directory and include platform-tools in PATH. Enable USB debugging and authorize your computer on the phone. Confirm the phone is listed by `adb devices`.

Run in `KumbhGo` or `KumbhGoPartner`:
```powershell
npm ci
npm run typecheck
npm run lint
npm test
adb reverse tcp:8081 tcp:8081
adb reverse tcp:5000 tcp:5000
npm start -- --reset-cache --max-workers 1
# In another terminal in the same app:
npm run android
```

Use one Metro server at a time on 8081. For simultaneous apps, start Partner on port 8082 and run `npm run android -- --port 8082`, plus `adb reverse tcp:8082 tcp:8082`.

If `android/app/debug.keystore` is absent, create a disposable development key before the first Android build (run inside the relevant app):
```powershell
keytool -genkeypair -storetype JKS -keystore android/app/debug.keystore -storepass android -keypass android -alias androiddebugkey -keyalg RSA -keysize 2048 -validity 365 -dname "CN=KumbhGo Development,O=Development,C=IN"
```
The keystore is ignored by Git. Production signing needs a separately managed release key. CI preview APKs contain their JavaScript bundle and do not require Metro; they still require local Flask on port 5000 and `adb reverse tcp:5000 tcp:5000`. CI builds ARM64 APKs with development signing.
API defaults to `http://localhost:5000` for physical Android over USB. Loopback HTTP is permitted by a narrowly scoped Android network security configuration; remote HTTP is blocked.
After changing native dependencies, stop Metro, run `android/gradlew clean`, rebuild and reinstall. A JavaScript reload alone cannot install RNSScreen. react-native-screens 4.28.0 is pinned alongside the existing RN 0.87.1.

Public build configuration:
```powershell
$env:KUMBHGO_API_URL = 'https://your-api.example'
$env:APP_ENV = 'production'
$env:SENTRY_DSN = ''
npm run configure
```
Only public URL, DSN, release and environment values enter the app bundle. Never put database, JWT, Google Cloud service credentials, billing or Sentry upload tokens in mobile configuration. The configure command reads process variables; it does not automatically read .env.

For iOS, install pods and build on macOS. iOS was not built on this Windows host.

## User app

Welcome, language selection, password registration/login and provider-backed OTP login; device-only secure session persistence with rotating refresh tokens. Home, Ghat Map, Explore, Services and Help tabs. Category discovery and detail, published menus/rooms, saved places, profile language, bookings/cancellation, notifications, emergency contacts, lost/found reports and auto requests.

Journey drafts collect arrival, transport, stay, food and places. The API persists only choices; saving does not create reservations, calculate packages, optimize routes, guarantee availability or take payments.

Ghat Map now uses native Google Maps in the visitor app; see [GOOGLE_MAPS_SETUP.md](GOOGLE_MAPS_SETUP.md) for SDK keys and native rebuild steps. The published-place list and external Google Maps directions remain available when the in-app map is unavailable. Pickup and business-location buttons request native location permission; manual coordinate entry remains available if permission is declined. Booking times use the native date/time picker. Source-branch Noto Serif and Plus Jakarta Sans fonts are bundled with their licenses. English is the primary interface; language choice persists and the home greeting supports Hindi and Marathi. Complete translated screen copy is remaining UX work.

## Partner app

Seven role catalogs: HOTEL, RESTAURANT, AUTO_RICKSHAW, CAB, PARKING, BUS, OTHER.
The server supplies field definitions and required private PDF documents. Draft saving, profile photo, role-specific details, private uploads, submission, review note and verification state are connected end to end.

The reviewer uses authenticated admin endpoints:
- GET /api/v1/admin/partners
- POST /api/v1/admin/partners/{id}/verification with status and note
- POST /api/v1/admin/partners/{id}/subscription with status and confirmed external billing_reference

Verification transitions are enforced. Approval starts a single 10-day trial; reapproval does not restart it. The current partner subscription flow uses Google Play/App Store billing with server-side purchase verification; Razorpay is reserved for restaurant orders. Store products, credentials, notifications, and the subscription/payment migrations must be configured before live billing. See [PAYMENTS_SETUP.md](PAYMENTS_SETUP.md). This delivery document describes the original app implementation; [FEATURE_MAP.md](FEATURE_MAP.md) and [VERIFICATION.md](VERIFICATION.md) are the current integration status.

Approved HOTEL/RESTAURANT/PARKING profiles publish listings and manage rooms, daily inventory, menus or parking availability. Auto partners update their current coordinates/availability and process ride transitions. CAB/OTHER manage service information and manual requests; BUS manages published route/schedule text. Partner bookings show the customer's request message and dates, and support confirmation, decline, completion and cancellation with refresh/retry. Cab dispatch, bus ticketing and live tracking are not implemented.

Legacy accounts without a PartnerProfile retain their existing approved-business workflows for backward compatibility. Enrolled partners cannot bypass verification using the legacy business approval endpoint. A production-wide migration policy for legacy partners must be decided before enforcing subscriptions on old accounts.

## Monitoring and integrations

Sentry initializes in all three projects when configured. Event allowlists remove requests, users, breadcrumbs, local variables and exception messages. Mobile native crash capture, replay and performance tracing are disabled because JavaScript beforeSend cannot scrub native events. Native crash reporting requires native privacy filters before enabling.

Google Cloud private document storage, Twilio Verify and routing adapters are prepared. Live tests require provisioned service credentials. Native FCM/APNs push registration is still outstanding; in-app notifications work and the legacy Expo push adapter is preserved for existing clients. No production deployment or live credentials are invented.

## Verification

Run mobile typecheck/lint/Jest independently. The GitHub workflow builds both existing native projects directly, tests PostgreSQL migration upgrade/downgrade and exercises Docker readiness. Preview APKs use disposable development signing and localhost API configuration; release-store signing and a real HTTPS backend remain deployment prerequisites.

Local results and CI links are tracked in VERIFICATION.md. Physical-device smoothness, upload picker behavior, USB connectivity and iOS require device verification; passing unit tests or creating an APK does not establish those results.

The mobile npm audit reports upstream high-severity build-toolchain advisories (including the braces/micromatch dependency chain). They were not force-fixed by replacing React Native. Review upstream fixes before a production release.
