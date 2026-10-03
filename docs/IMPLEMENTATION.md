# Application implementation

> Historical reference for `feature/kumbh-mitra-end-to-end`. The current `kumbh-mitra-main` branch contains two React Native CLI apps in `KumbhGo/` and `KumbhGoPartner/`. Use [current setup and scope](KUMBHGO_DELIVERY.md) and [current verification](VERIFICATION.md).

The React Native mobile app and shared web client live in `frontend/` (Expo SDK 57, React Native 0.86,
TypeScript, Expo Router). It follows the supplied Stitch palette, typography,
rounded service cards, language control, and mobile bottom navigation, with a
sidebar at desktop widths. Design reference:
https://stitch.withgoogle.com/projects/5819051769806954964

The mockup's official endorsements, dates, fares, crowd counts, weather, sensor
readings, and emergency dispatch claims are not treated as verified data.

## Run locally

Backend (Python 3.12), from `backend/`:

```sh
python -m venv .venv
# Activate .venv; on Windows use .venv\Scripts\Activate.ps1.
python -m pip install -r requirements.txt
# Copy .env.example to .env and replace both signing secrets.
python -m flask --app run db upgrade
python -m flask --app run seed-demo
python -m flask --app run run --host 0.0.0.0 --port 5000
```

Demo seeding is optional, idempotent, explicitly labelled, and disabled in
production. It does not seed emergency numbers, official bulletins, credentials,
or real businesses. Existing databases created with `db.create_all()` need a
backup and schema comparison before migration adoption; do not blindly stamp
the initial migration on a database containing data.

Frontend (Node 24), from `frontend/`:

```sh
npm ci
# Copy .env.example to .env; EXPO_PUBLIC_API_URL is the backend ORIGIN.
npm run web
# Mobile:
npm run android
```

For an Android emulator, use `http://10.0.2.2:5000`. For a physical phone, use
the computer's reachable LAN address and allow that development port on your
own network. Expo Go needs a matching SDK; native development builds can be
generated with `npx expo run:android`. Java/Android SDK are required locally.

### Install the Android preview on a phone

The `App verification` workflow on `feature/kumbh-mitra-end-to-end` builds an
ARM64 APK artifact called `kumbh-mitra-android-local-preview`. Download and unzip
the artifact from a successful run. This preview bundles its JavaScript and
assets, so it does not need Metro. It uses the generated development signing
key and the separate package `com.kumbhmitra.app.preview`; it is not a store release.

For this local preview, start Flask on port 5000, connect an Android ARM64 phone
with USB debugging enabled, then use Android platform-tools:

```sh
adb install -r app-release.apk
adb reverse tcp:5000 tcp:5000
```

Open **Kumbh Mitra Preview** on the phone. The compiled API origin is
`http://127.0.0.1:5000`; `adb reverse` connects that phone port to the computer's
Flask server. Repeat reverse after reconnecting the phone. The app opens without
Metro, but discovery, accounts and bookings still require this API connection.
Use only disposable test accounts for this local HTTP preview.

For a preview users can open without a connected computer, deploy the API to
HTTPS, configure `EXPO_PUBLIC_API_URL` in the EAS preview environment, link the
project to your Expo account, and run from `frontend/`:

```sh
npx eas-cli@latest build --platform android --profile preview
```

The `preview` and `production` profiles reject missing, local or non-HTTPS API
origins. Production disables Android cleartext traffic. The development profile
includes `expo-dev-client`; start Metro with `npm start -- --dev-client` after
installing that development build. EAS and store signing require the owner's
account and credentials and have not been executed here. These build modes
follow [Expo's APK guide](https://docs.expo.dev/build-reference/apk/).

Production web output: `npm run build:web`; serve `frontend/dist` with SPA
fallback to index.html. The local preview helper is
`python scripts/serve_web.py` from the repository root.

## Docker / PostgreSQL

Copy the root `.env.example` to `.env`, set three random URL-safe values, then:

```sh
docker compose up --build -d --wait
docker compose exec api python -m flask --app run seed-demo
```

The API applies migrations before Gunicorn starts; PostgreSQL and Redis have
health checks. Uploads persist in a named development volume. Only the API port
is published, bound to localhost. This Compose configuration is development,
not an Azure deployment.

## Accounts and roles

Public registration creates only users or business owners. Create the first
administrator with `python -m flask --app run create-admin`; it prompts for a
password without echoing it. Use create-driver similarly for driver accounts.
Administrative and driver roles must be provisioned
by a trusted operator, not public registration. Business approval enables an
owner to publish their listing, add menu items or room types, publish nightly
inventory, and confirm bookings.

Passwords require 12–128 characters. Access tokens last 15 minutes; refresh
sessions last 30 days, rotate on refresh, and are revoked on logout or replay.
The database's current active flag and role are checked on protected requests.
Web refresh tokens use HttpOnly cookies plus CSRF; native refresh tokens use
SecureStore. Access tokens remain in memory. Host production web and API on the
same site (for example app.example.com and api.example.com); cross-site cookies
are intentionally not enabled.

## Integrations and production configuration

Set `APP_ENV=production`. Startup rejects development secrets, SQLite,
in-memory rate limiting, wildcard/non-HTTPS CORS, mock OTP, and local upload
storage. Required: independent random SECRET_KEY and JWT_SECRET_KEY of at least
32 characters, PostgreSQL DATABASE_URL, Redis RATELIMIT_STORAGE_URI, explicit
HTTPS CORS_ORIGINS, Azure private blob storage configuration.

- SMS: `OTP_ENABLED=true`, `OTP_PROVIDER=twilio`, TWILIO_ACCOUNT_SID,
  TWILIO_AUTH_TOKEN, TWILIO_VERIFY_SERVICE_SID. Twilio Verify handles delivery;
  local challenges enforce five-minute expiry, five attempts, and one use.
  Development mock requires both OTP_ENABLED=true and OTP_PROVIDER=mock.
- Uploads: STORAGE_PROVIDER=azure; use AZURE_STORAGE_ACCOUNT_URL plus managed
  identity, or AZURE_STORAGE_CONNECTION_STRING; AZURE_STORAGE_CONTAINER must
  already exist and be private. Give the server access to that container.
  Photos are validated and re-encoded without EXIF; PDF documents are sanitized,
  stored privately, and returned only to the owner or an administrator.
- Routing: ROUTING_URL points to an OSRM-compatible service. Without it, the
  response explicitly says straight_line_estimate. FARE_BASE and FARE_PER_KM are
  estimates, not officially approved fares.
- Push: register Expo tokens using PUT /notifications/device. Set
  EXPO_ACCESS_TOKEN, enable enhanced push security for the Expo project, and
  run `flask --app run deliver-notifications` from a scheduled worker.
  Booking notifications persist in the inbox even without push delivery.
  Provider acceptance is not proof the device received the notification.
  Device enrollment/removal is available from the native Notifications screen.
  Configure EXPO_PUBLIC_EAS_PROJECT_ID and the EAS project's FCM/APNs
  credentials; Expo Go does not support remote push on Android.
  Provider receipt polling remains follow-up work.

Do not put any server credential in an EXPO_PUBLIC variable.

## Operational behavior

Hotel bookings reserve one room of the chosen room type for the interval.
Nightly inventory must be explicitly published. Parking bookings reserve one
car space. PostgreSQL row locks serialize competing reservation attempts.
Cancellation releases the reservation; owners control confirmation/completion.
There is no payment processing.

Drivers publish foreground locations, require administrator approval, and can
accept and progress rides. Nearby results expire after five minutes. No
background tracking, automatic dispatch, or guaranteed arrival is claimed.
Parking operator readings expire after 15 minutes; live bus state needs a source
and a reading less than five minutes old. Crowd sensors are not connected.

Maps use Leaflet and an operator-configured OSM-derived raster endpoint
(EXPO_PUBLIC_MAP_TILE_URL). The community tile server rejected requests in this
environment, so it is not silently used as a production default. Until a
licensed/self-hosted endpoint is configured, the app shows the place list and
external Directions without broken map imagery. Retain required provider
attribution and verify its usage policy before deployment. Requests preserve
web origin referrers and identify the native app; no offline tile download or
prefetch is implemented. For OSM community tiles, follow the
[OSMF tile usage policy](https://operations.osmfoundation.org/policies/tiles/).

## Verification commands

```sh
# backend
python -m ruff check .
python -m pytest -q
python -m flask --app run db upgrade
python -m flask --app run db check
# frontend
npm run lint
npm run typecheck
npm test
npm run build:web
```

GitHub Actions adds a real PostgreSQL service test, migration downgrade/upgrade,
Docker Compose startup/health, and Android Gradle APK compilation. Results are
recorded in VERIFICATION.md after the jobs actually run.
