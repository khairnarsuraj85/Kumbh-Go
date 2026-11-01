# UI refresh — KumbhGO-UI

See [the KumbhGo UI report](KUMBHGO_UI.md) for the new logo, themes, fonts, Android safe-area handling, dependency review and current verification evidence. The sections below describe earlier builds and are retained as history.

# Previous native apps — kumbh-mitra-main

2026-10-03: Both React Native CLI apps pass TypeScript and ESLint (zero errors; 9 customer / 5 partner styling warnings). KumbhGo: 7 Jest tests passed. KumbhGoPartner: 15 Jest tests passed, including dynamic onboarding for all seven partner types and the operator request-confirm-complete flow. API: 65 SQLite tests passed. Both Alembic upgrades and the schema drift check passed locally. Flask health, database readiness and the seven-role catalog return HTTP 200. Metro starts and bundles current Android JavaScript for both apps. A live local API smoke test passed signup, journey saving, hotel-room booking and cancellation; the temporary account was deactivated afterward.

[Native build run 37118364677](https://github.com/khairnarsuraj85/Kumbh-Mitra/actions/runs/37118364677) at d2e4479 passed both native Android builds, both mobile check jobs, PostgreSQL migration round-trip/tests, Docker startup/health/readiness/schema checks and Gitleaks. Each APK passed CI checks for its embedded JavaScript bundle and signature.

[Final application run 37119368617](https://github.com/khairnarsuraj85/Kumbh-Mitra/actions/runs/37119368617) at 49ff25bc5dd4c10c070ad743cdb938c8ddc96b59 passed all seven jobs: both mobile checks, both Android release builds, PostgreSQL, Docker and Gitleaks. [Backend CI](https://github.com/khairnarsuraj85/Kumbh-Mitra/actions/runs/37119368603) passed. Subsequent verification/setup documentation edits do not change application code.

Download the current preview artifacts (each ZIP contains app-release.apk):

- [KumbhGo customer APK](https://github.com/khairnarsuraj85/Kumbh-Mitra/actions/runs/37119368617/artifacts/11272179593): 33,671,303 bytes; SHA-256 `0b4dd6f437b116463ea5ce58f1834e2582cd7216659398e3770be59fb383891e`.
- [KumbhGoPartner APK](https://github.com/khairnarsuraj85/Kumbh-Mitra/actions/runs/37119368617/artifacts/11272652882): 32,893,269 bytes; SHA-256 `4499089516e5747029de4e9ba89d45dd551839ed9e776deb436548ac7f0713f2`.

Both downloaded APKs passed local ZIP integrity checks, contain assets/index.android.bundle and contain ARM64 native libraries only. Android CI verified APK signatures. On a USB-connected Android phone, run `adb reverse tcp:5000 tcp:5000`, keep Flask running, and use `adb install -r path/to/app-release.apk`. If another preview with a different development signing key is installed, Android may require uninstalling it first; uninstalling deletes that app's local data.

All three project .env files and local APKs/keystores/databases are ignored; .env.example is tracked in all three projects and the root. The tracked iOS .xcode.env files contain only Node executable discovery, not application secrets. Changed files were reviewed before committing; no application secrets were detected in the delivery commits.

Preview APKs are ARM64, development-signed and configured for localhost Flask over USB. Live Google Cloud Storage, Twilio, Sentry, routing and native push registration remain unverified or outstanding as described in the delivery scope. These builds are not store releases.

See [delivery scope and limitations](KUMBHGO_DELIVERY.md). The reports below describe the earlier branch and must not be treated as verification of these two native apps.

---

# Verification

Work branch: feature/kumbh-mitra-end-to-end (created at the user's request).
Approved base: feature/backend-foundation (the repository has no main branch).
Merged upstream commit 9762fab to preserve separate user/business-owner flows.

## Executed locally on Windows, 3 October 2026

- Backend: 48 pytest tests passed on SQLite; Ruff and pip check passed.
- Frontend: 20 Jest tests passed, including login/booking success and error flows
  and Android preview/production API configuration checks.
- Frontend lint and TypeScript checks passed after fixes.
- Web export completed successfully.
- Initial migration c91d1d7de014 applied successfully; Alembic schema check found
  no additional operations.
- Flask started on port 5000. Browser discovery loaded the explicitly labelled
  demo restaurant from the API.
- Desktop and 390px mobile layouts visually reviewed against the Stitch design.
- Browser: login, reload/refresh-cookie restoration, hotel reservation, saved
  places, cancellation, notification read state, Hindi navigation and logout
  exercised against the real local API.
- Browser owner/admin flow: business submission, approval, listing publication,
  room creation and nightly inventory update. The resulting inventory was also
  checked in the database. Disposable review accounts were disabled and their
  sessions revoked after testing; the review listing was hidden.
- Flask health, readiness and OpenAPI endpoints returned HTTP 200.

## Continuous integration

[Mobile preview run 37103195243](https://github.com/khairnarsuraj85/Kumbh-Mitra/actions/runs/37103195243)
uses new-branch commit 7960e411e09b80da8ac6bfe884018a34a919d5c8. Frontend lint,
TypeScript, 20 tests and web export passed. All 48 PostgreSQL tests, migration
upgrade/check/downgrade/upgrade, and Docker startup/health/readiness/schema
checks passed. The ARM64 Android local-preview APK build passed, including
verification of its embedded JavaScript bundle and APK signature.

Download the `kumbh-mitra-android-local-preview` artifact from that run (artifact
11267151650). Gradle completed successfully in 21m 11s. The APK uses development
signing and connects to local Flask via USB port forwarding, as described in
IMPLEMENTATION.md. It has not been installed or exercised on a physical phone
in this environment. A deployed backend was mentioned, but its actual HTTPS
URL has not yet been supplied or verified; it is not baked into this APK.
The downloaded APK is 43,921,335 bytes, contains only ARM64 native libraries,
and passed ZIP integrity inspection. SHA-256:
`226f66ef9b2b931494fa9ca560291c75afbe866098e5783248d432289b425298`.

[Final regression run 37104674733](https://github.com/khairnarsuraj85/Kumbh-Mitra/actions/runs/37104674733)
and [Backend CI 37104674807](https://github.com/khairnarsuraj85/Kumbh-Mitra/actions/runs/37104674807)
passed frontend checks/20 tests/web export, 48 backend tests on both SQLite and
PostgreSQL, migration round-trip and Docker checks at be9424c. A hardcoded
booking date had expired during the session; the corrected fixture always uses
a future date while still checking timezone conversion. The application code is
unchanged from the verified APK commit, so the Android job was intentionally
skipped for this test-only change.

Expo Doctor: 21/21 checks passed locally.

Docker, Java and Android SDK are not installed locally; those checks execute on
GitHub's Linux runner. The older debug APK needs a Metro development server.
The new local-preview target bundles JavaScript and uses development signing;
it connects to local Flask with adb reverse. Production signing, iOS compilation,
and on-device testing are not inferred from a successful Gradle build.

## External-service and product limits

Google Cloud Storage, Twilio Verify, routing, and Expo push adapters have mocked contract
tests. Live provider verification requires the project's credentials and
resources; no messages were sent to real users and no cloud deployment occurred.
The backend has Expo push-token endpoints and a delivery adapter, but neither
mobile app currently enrolls/removes device tokens. In-app notifications work;
push delivery remains unavailable until mobile registration and provider
configuration are added. Provider receipt polling remains pending.

The map has published places, not crowd telemetry. There is no emergency
dispatch integration, verified official data feed, generic hotel/parking
booking checkout, continuous driver background tracking, or app-store release
signing. Restaurant Razorpay Route checkout and native partner-store
subscriptions are implemented locally, but are not live-ready; see
[PAYMENTS_SETUP.md](PAYMENTS_SETUP.md) for provider, migration and sandbox
requirements.

The earlier browser map test used OSM. The visitor Ghat Map has since been
replaced with native Google Maps; the earlier result does not verify this
implementation. SDK key configuration, enabled Google services and live tile
verification are described in [GOOGLE_MAPS_SETUP.md](GOOGLE_MAPS_SETUP.md).

Primary navigation supports English, Hindi, and Marathi. Some operational forms
and explanatory strings remain English; a full localization review is pending.

## Dependency and secret review

The npm audit reports 51 high-severity affected dependency nodes, rooted in two
upstream advisories: braces <=3.0.3 (deep-pattern stack exhaustion) and node-forge
<=1.4.0 (RSA signature verification). These are Expo/build-tool dependencies;
current npm releases provide no patched version. Safe overrides updated
decode-uri-component and xcode's uuid dependency, removing 10 moderate findings.
Do not use audit fix --force: it proposes incompatible Expo downgrades. The
remaining upstream advisories need resolution before a production release.

Gitleaks scanned 11 available commits and found two test-only signing-secret
fixtures in de241fd and the concurrent upstream c8086c4, not deployed credentials. No production credential was
identified. Local .env files are ignored and three .env.example files exist.
The implementation, map-fix and mobile-preview staged scans found no leaks. Changed files and
diff whitespace checks were reviewed before each push.

## Concurrent upstream work

The approved base used here is feature/backend-foundation at 9762fab6db32c82ca75ed7cb1bd28985b7bf5036.
During implementation the owner separately pushed c8086c4 and 1d8324a to that
branch, adding overlapping authentication/storage changes and a different
initial migration. Those newer commits are not included in this feature branch.
Before merging, reconcile the two migration histories and any existing deployed
database; do not combine both initial schema revisions or blindly stamp either.
This feature branch runs and is tested independently. No main branch was created
or pushed.
