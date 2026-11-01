# Frontend API Guide

## Implementation status

This guide describes the implemented API used by the Expo client. See
[verification](VERIFICATION.md) for executed checks and external service limits.

## Base URL

The Expo client uses EXPO_PUBLIC_API_URL=https://your-api-domain (origin only)
and appends /api/v1. Local API: http://localhost:5000/api/v1.

## Authentication

Register or log in, then send Authorization: Bearer <access_token>. Native
clients store refresh_token in SecureStore. POST /auth/refresh accepts the
refresh JWT in Authorization and rotates it; replace the stored token.
Refresh-token replay revokes that session. Logout revokes access and refresh.
Access lasts 15 minutes, refresh sessions 30 days.

Web clients send X-Client-Platform: web and credentials: include. The refresh
token stays in an HttpOnly cookie, omitted from JSON. Send X-CSRF-TOKEN from
the csrf_refresh_token cookie on refresh. If the API uses a different host,
GET /auth/csrf with credentials returns the CSRF token; CORS restricts access.
Web/API must be same-site HTTPS in production.

OTP is opt-in via OTP_ENABLED=true and OTP_PROVIDER=twilio plus provider
credentials. POST /auth/otp/send returns challenge_id, never the code.
POST /auth/otp/verify requires phone, challenge_id and code. Challenges expire
after five minutes, permit five attempts and are single use. OTP signs in an
existing active account. Mock OTP is rejected in production.

There are two client applications using this backend. The user app registers with the default `account_type: "user"`. The business owner app registers with `account_type: "business_owner"`. Clients cannot register admin roles.

## Request conventions

Send JSON with `Content-Type: application/json`. Lists use `page` and `limit`; `limit` is capped at 100. Coordinates are decimal `latitude` and `longitude` values, and `radius` is interpreted in kilometres by location-aware implementations. API responses always have `success`, `data`, and `message`; errors include a stable `error.code` and field-level validation details.

## Main workflows

- Discovery: call `/restaurants`, `/hotels`, `/parking`, `/places/nearby`, or `/search`; every returned location includes coordinates suitable for map markers.
- Rickshaw: call `/rickshaw/estimate` first. The result is an estimate, not a government-approved fare. Authenticated users can create `/rickshaw/requests`; status progresses from `searching` through provider states to `completed` or `cancelled`.
- Booking: POST /bookings requires service_type (hotel or parking), service_id,
  start_time and end_time. For hotel, service_id is the ROOM ID, not hotel ID.
  Times require a timezone, must start in the future and span at most 30 days.
  Hotel stays require at least one night and published nightly inventory;
  metadata.guests defaults to 1 and cannot exceed room capacity. PostgreSQL
  row locks prevent overselling. Pending/confirmed reservations consume capacity.
  Owners confirm and complete bookings; cancellation releases inventory.
  Payment is not implemented.
- Notifications: GET /notifications; POST /notifications/{id}/read or
  /notifications/read-all. PUT/DELETE /notifications/device accepts an Expo
  token. Native device-alert controls enroll/unregister the token. The worker
  deliver-notifications sends persisted outbox entries to Expo when configured.
- Business owner: submit `/businesses`; the initial status is `pending`. Use `/businesses/mine` for the owner's portfolio and `/businesses/dashboard` for owner metrics. Admin approval moves a business to `approved`; rejected and suspended businesses should be treated as unavailable. Normal user accounts cannot create or manage businesses.
- Uploads: POST /uploads accepts multipart file and purpose (photo or
  business_document). A 201 response returns id, url, mime_type, size and is_public.
  Photos are content-validated/re-encoded; sanitized PDF business documents
  require owner/admin authentication to download. Only upload references owned
  by the caller can be attached to reports or businesses. Google Cloud Storage is
  required in production; local development persists to instance/uploads.

## Owner and driver operations

An approved owner uses GET/PUT /businesses/{id}/listing, POST
/businesses/{id}/menu, POST /businesses/{id}/rooms and PUT
/businesses/{id}/rooms/{room_id}/availability with date (YYYY-MM-DD) and
available (inventory for that night). GET /businesses/{id}/bookings and POST
/businesses/{id}/bookings/{booking_id}/status manage reservations.
GET /hotels/{id}/availability requires check_in/check_out timestamps.

Trusted operators create driver accounts with the create-driver CLI. A driver
PUTs /driver/profile with vehicle_number, available and coordinates. Admins
approve it via POST /admin/drivers/{id}/approve. GET /driver/requests lists
available/assigned rides. POST /driver/requests/{id}/status accepts accepted,
arriving, trip_started, completed or allowed cancellation transitions.
Only one active ride per driver is allowed. Rider GET /rickshaw/requests/{id}
returns current status and assigned vehicle. Foreground polling is used;
background tracking and automatic dispatch are not implemented.

## Safety and data freshness

Parking availability, driver proximity, live bus status, official announcements, emergency contacts, and real-world business facts are not fabricated. A frontend should display `unknown`, empty, or admin-managed data as returned instead of presenting it as live.

## Endpoint reference

The complete method/path table and response conventions are in [API.md](API.md). The following representative request creates a user:

```json
POST /api/v1/auth/register
{
  "name": "Asha Visitor",
  "phone": "+919876543210",
  "language": "en-IN",
  "password": "use-a-local-development-password"
}
```

Native responses include user, access_token and refresh_token; web omits
refresh_token and sets the HttpOnly cookie. Never log these tokens.
