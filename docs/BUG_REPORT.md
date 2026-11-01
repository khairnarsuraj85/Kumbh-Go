# KumbhGo audit and fix report

Audit snapshot: 2026-10-17. Existing worktree changes were present before this audit and were preserved. No commit, push, database migration, or deployment was performed.

## Fixes made during this audit

| Finding | Change | Verification |
|---|---|---|
| Dark visitor theme used cream text on `#D87334`, measured at 3.09:1 against the 4.5:1 body/button threshold. | Dark hero background changed to the existing partner dark brown `#6E210C`, retaining the light hero text. | Visitor appearance test passes for both palettes. |
| Visitor API-session tests mocked only `Response.json()`, while the real API client reads `Response.text()` to handle JSON, empty and malformed bodies. Three session tests therefore failed before exercising auth logic. | Test response helper now provides both `text()` and `json()` with the same serialized response body. | Visitor API-session tests pass; all 22 visitor Jest tests pass. |
| Generated OpenAPI said file download was fully public even though private business documents require owner/admin JWT. It also marked public bus-partner discovery routes as bearer-protected. | OpenAPI now documents optional bearer auth for mixed public-photo/private-document reads and no auth for the public bus listing/detail endpoints. Added regression tests. | Backend full suite passes, including new OpenAPI security assertions. |
| Android location permission responses did not distinguish “never ask again” from a normal denial, even though the shared result type had a `blocked` state. | Both mobile helpers now return `blocked` with a Settings/manual-coordinate message while preserving coarse-location and normal-denial behavior. Added focused tests in both apps. | Location permission helper tests pass; physical permission prompts still need device verification. |

## Remaining findings

| Priority | Finding | Impact / next action |
|---|---|---|
| P1 — environment blocker | Mobile defaults target `http://localhost:5000`. This is only valid on the development host; physical devices need USB forwarding or a reachable address. A production build needs HTTPS. Production API also rejects missing PostgreSQL, Redis, strong signing keys, explicit HTTPS CORS origins and private Google Cloud Storage. | Configure a reachable Google Cloud staging API and production-like providers; apply the current Alembic head there, then verify login and representative user/partner flows from Android devices. No credentials were available to do this here. |
| P1 — no live end-to-end evidence | Mobile tests mock networking/native storage; backend tests use in-memory SQLite. No installed app was connected to the backend in this audit. | Add/run a connected smoke journey for user registration/login, directory search, partner onboarding, an owner-only mutation, and partner status update against a migrated staging database. Keep payment states provider-backed. |
| P1 — payment integration awaits provider/store setup | Razorpay Route restaurant checkout and store-native partner subscriptions now have local server/client flows; no provider keys, linked account, store product, migrated database, staging backend or sandbox/device payment is available in this workspace. | Follow [PAYMENTS_SETUP.md](PAYMENTS_SETUP.md), configure test-mode providers and store products, apply reviewed migrations through `b47c3a9d105e` on staging, then verify purchase, failure, duplicate callback, refund, cancellation, restore and renewal paths before release. |
| P2 — push delivery is not connected to mobile | API models and device registration routes exist, but the mobile apps expose notification list/read only and do not register device tokens. Push delivery also requires `EXPO_ACCESS_TOKEN`. | Configure provider credentials and add device registration/token refresh handling before claiming push alerts work. |
| P2 — Google map requires provider configuration and network | Ghat map now uses native Google Maps on Android/iOS with API-backed coordinates. Native keys, enabled SDKs and billing are required for live tiles. The location list/external directions remain usable when no key is configured or tiles load slowly. | Follow `GOOGLE_MAPS_SETUP.md`; verify package/certificate or bundle restrictions, Google attribution, airplane mode, and real marker/directions behavior on hardware. No GPS permission is requested by the Ghat Map itself. |
| P2 — guide/transport visitor inquiry is not a confirmed booking | Guide inquiries create pending requests and must be confirmed by the partner. Bus schedules are configured operator data, not a live transit feed. | Keep confirmation/live-data wording explicit in UI; test an approved partner and pending-to-confirmed transition on staging. |
| P3 — OpenAPI schemas are broad for new partner mutations | New bus/guide mutation bodies are represented as generic JSON objects in generated OpenAPI, even though route validation exists. | Add detailed request schemas when the contracts stabilize so external clients can validate fields before sending. |
| P3 — physical permission/network behavior remains unverified | Android/iOS declarations and runtime permission helper exist, but device GPS-off, denied/blocked, offline and physical-device API URL paths were not run. | Run the manual mobile checklist in `FEATURE_MAP.md` on supported Android/iOS devices. |

## Checks performed

- API: prior audit baseline was 78 tests passed; lint/compile passed and Alembic had head `e35a9d42bc10` before the restaurant order revision was added. Those checks predate this implementation and do not validate the new order code.
- Visitor app: all 7 Jest suites / 22 tests passed after the location tests were added; TypeScript `--noEmit` passed. ESLint completed with 5 inline-style warnings and no errors.
- Partner app: all 11 Jest suites / 46 tests passed after the location tests were added; TypeScript `--noEmit` passed. ESLint completed with 47 warnings (primarily no-void and inline styles) and no errors.
- Android: both visitor and partner `assembleDebug` tasks succeeded. Install/run could not be verified because no emulator or device is connected. No release or iOS build was run. A release build still needs HTTPS API configuration and release signing credentials.
- `git diff --check` passed; it reports only a line-ending normalization warning for `KumbhGo/src/shared/i18n/i18n.ts`.

## Partner types preserved

`HOTEL`, `RESTAURANT`, `AUTO_RICKSHAW`, `CAB`, `PARKING`, `BUS`, `TOUR_GUIDE`, and `OTHER` remain present in the mobile types and backend catalog. This audit did not remove a partner choice or migrate/deploy the database.

## Three highest-priority next steps

1. Configure and migrate a staging API with PostgreSQL/Redis and the required production-like settings; point a physical device to HTTPS staging and verify auth plus owned partner mutations.
2. Run connected mobile journeys for all existing partner types and the visitor discovery/booking-request paths, with seeded test records and no fake confirmation/payment states.
3. Verify restaurant Razorpay Route checkout and partner store subscriptions in their configured sandbox/staging environments. Push-token registration remains a separate mobile/provider integration gap.


## Safe end-to-end verification follow-up

- `adb devices -l` detected no device. The local API port check also found nothing listening on port 5000. No app installation, login, API journey, permission prompt, map rendering, or live partner account was tested on-device.
- Debug APKs currently present: `KumbhGo/android/app/build/outputs/apk/debug/app-debug.apk` (`com.kumbhgo`) and `KumbhGoPartner/android/app/build/outputs/apk/debug/app-debug.apk` (`com.kumbhgopartner`). Install commands and the manual checklist are in [ANDROID_SMOKE_TEST.md](ANDROID_SMOKE_TEST.md). Both are debug builds and need the matching Metro server.
- Confirmed development configuration issue: the visitor app sent its default Android API requests to `localhost:5000`, which resolves to the emulator itself. Its development Android default now uses `10.0.2.2:5000`, matching the partner app. A regression test covers this. Physical phones still need a configured reachable API origin.
- Checks after that fix: visitor Jest 8 suites / 23 tests passed; visitor TypeScript check passed; ESLint passed for the changed config and test files. The focused API push-registration test passed (1 passed, 7 deselected). Partner `assembleDebug` completed successfully; it emitted existing Gradle/Kotlin deprecation and KSP compatibility warnings. The prior full backend/mobile suites remain as recorded above; they were not rerun wholesale because those sources were unchanged.
- Restaurant pickup orders now offer pay-at-restaurant or Razorpay Route checkout after acceptance; payment callbacks are server-verified and cancellation refunds request a Route reversal. Partner subscription checkout uses Google Play/App Store billing and backend verification. The migration has not been applied and provider/store sandbox behavior remains unverified. Push-token registration is still absent; the backend also needs `EXPO_ACCESS_TOKEN` and an operational `flask deliver-notifications` worker. See [PAYMENTS_SETUP.md](PAYMENTS_SETUP.md) and [ANDROID_SMOKE_TEST.md](ANDROID_SMOKE_TEST.md).
- No migration, deployment, commit, or push was performed. The next action is to connect a device and run the checklist against a configured test/staging API.
