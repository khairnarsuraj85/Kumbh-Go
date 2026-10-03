# Kumbh Mitra API

Base URL: `http://localhost:5000/api/v1` locally, or `https://<azure-domain>/api/v1` in Azure. JSON requests use `Content-Type: application/json`. Protected routes use `Authorization: Bearer <JWT>`.

## Common responses

Success responses contain `success`, `data`, and `message`. Collections also contain `pagination` with `page`, `limit`, `total`, and `total_pages`. Collection defaults are `page=1`, `limit=20`; the maximum limit is 100.

Errors contain `success: false` and `error.code`, `error.message`, and `error.fields`. Codes include `VALIDATION_ERROR` (400), `UNAUTHORIZED` (401), `FORBIDDEN` (403), `NOT_FOUND` (404), `CONFLICT` (409), `RATE_LIMITED` (429), `INTERNAL_ERROR` (500), and `SERVICE_UNAVAILABLE` (503).

## System and authentication

| Method | Endpoint | Auth | Purpose |
|---|---|---|---|
| GET | `/health` | No | Service health |
| GET | `/ready` | No | Database readiness |
| POST | `/auth/register` | No | Create a user |
| POST | `/auth/login` | No | Login with phone/password |
| POST | `/auth/refresh` | Refresh JWT | Issue an access token |
| POST | `/auth/logout` | Access JWT | Revoke the session and clear web cookies |
| GET | `/auth/csrf` | Refresh cookie | Web CSRF token bootstrap |
| GET | `/auth/me` | Access JWT | Current identity |
| POST | `/auth/otp/send` | No | OTP abstraction; disabled unless configured |
| POST | `/auth/otp/verify` | No | Verify configured OTP provider |

## Discovery

`GET /restaurants`, `/hotels`, `/parking`, `/places/nearby`, `/bus/stops`, `/bus/routes`, `/kumbh/updates`, `/emergency`, and `/search` are public collection endpoints. Each supports `page` and `limit`; discovery routes accept the documented domain filters such as `latitude`, `longitude`, `radius`, category, and price bounds. Detail endpoints use `/{id}`. Restaurant menu/reviews, hotel rooms/availability, parking availability, and bus route status use their nested paths.

## Authenticated operations

| Method | Endpoint | Purpose |
|---|---|---|
| GET/PATCH/DELETE | `/users/me` | Read, update, or deactivate profile |
| GET/POST/DELETE | `/users/me/saved-places` | Manage saved places |
| POST | `/rickshaw/estimate` | Return an explicitly estimated INR fare |
| GET | `/rickshaw/drivers/nearby` | Approved, available foreground locations younger than five minutes |
| POST/GET | `/rickshaw/requests`, `/rickshaw/requests/{id}` | Create and track ride requests |
| POST/GET | `/lost-found/lost`, `/lost-found/found`, `/lost-found` | Report and browse items |
| POST/GET | `/bookings`, `/bookings/{id}` | Generic bookings |
| POST | `/bookings/{id}/cancel` | Cancel an owned booking |
| GET/POST | `/notifications`, `/notifications/{id}/read` | Notification inbox |
| POST/PATCH/GET | `/businesses`, `/businesses/{id}` | Register and manage an owned business |
| POST | `/uploads` | Validate an authenticated multipart upload |

## Admin

Admin and super-admin JWTs can use `/admin/dashboard`, `/admin/businesses`, business approval/rejection/suspension, `/admin/kumbh/updates`, and `/admin/emergency` management routes. Admin-created Kumbh and emergency information is not seeded or invented by this project.

The current route/schema reference is generated at /api/v1/docs, with a
Swagger viewer at /api/v1/docs/ui. See FRONTEND_API_GUIDE.md for the implemented
owner listing/inventory, driver status, uploads, CSRF and push-device contracts.
