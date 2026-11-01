# Kumbh Mitra Frontend Endpoint Reference

This is the single endpoint reference for the React Native frontend.

## Base URL

Local:

```text
http://localhost:5000/api/v1
```

Google Cloud staging/production:

```text
https://<cloud-run-or-custom-domain>/api/v1
```

All endpoint paths below are relative to the Base URL. Example: `GET /health` means `GET https://<cloud-run-or-custom-domain>/api/v1/health`.

## Headers

JSON requests:

```http
Content-Type: application/json
```

Authenticated requests:

```http
Authorization: Bearer <access_token>
```

Upload requests use `multipart/form-data` with a form field named `file`.

## Standard responses

Success:

```json
{
  "success": true,
  "data": {},
  "message": "Success"
}
```

Collection:

```json
{
  "success": true,
  "data": [],
  "pagination": {
    "page": 1,
    "limit": 20,
    "total": 0,
    "total_pages": 0
  },
  "message": "Data fetched successfully"
}
```

Error:

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Invalid request",
    "fields": {}
  }
}
```

Collection defaults: `page=1`, `limit=20`. Maximum `limit=100`.

Common error codes: `VALIDATION_ERROR` 400, `UNAUTHORIZED` 401, `FORBIDDEN` 403, `NOT_FOUND` 404, `CONFLICT` 409, `RATE_LIMITED` 429, `INTERNAL_ERROR` 500, `SERVICE_UNAVAILABLE` 503.

---

## 1. System and API documentation

| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/` | No | Basic service response. This route is outside `/api/v1`; full URL is the server root. |
| GET | `/health` | No | Health check. |
| GET | `/ready` | No | Readiness check including database connectivity. |
| GET | `/docs` | No | OpenAPI JSON document. |

Health response:

```json
{
  "success": true,
  "data": {
    "status": "healthy",
    "service": "kumbh-mitra-api",
    "version": "1.0.0"
  },
  "message": "Success"
}
```

## 2. Authentication

| Method | Path | Auth | Body |
|---|---|---|---|
| POST | `/auth/register` | No | `name`, `phone`, optional `email`, `language`, `password`, `account_type` |
| POST | `/auth/login` | No | `phone`, `password` |
| POST | `/auth/refresh` | Refresh token | No body |
| POST | `/auth/logout` | Access token | No body |
| GET | `/auth/me` | Access token | No body |
| POST | `/auth/otp/send` | No | `phone` |
| POST | `/auth/otp/verify` | No | `phone`, `code` |

Supported languages: `en-IN`, `hi-IN`, `mr-IN`.

`account_type` can be `user` (default) or `business_owner`. The client cannot register admin roles.

Register example:

```json
{
  "name": "Asha Visitor",
  "phone": "+919876543210",
  "email": "asha@example.com",
  "language": "en-IN",
  "password": "development-password"
}
```

Authentication response data contains `user`, `access_token`, and `refresh_token`. Store tokens securely. OTP is disabled unless explicitly enabled by the backend configuration; the mock OTP must never be used in production.

## 3. User profile and saved places

| Method | Path | Auth | Body or query |
|---|---|---|---|
| GET | `/users/me` | Access token | No body |
| PATCH | `/users/me` | Access token | Optional `name`, `email`, `language` |
| DELETE | `/users/me` | Access token | No body; deactivates account |
| GET | `/users/me/saved-places` | Access token | `page`, `limit` |
| POST | `/users/me/saved-places` | Access token | `place_id`, `place_type` |
| DELETE | `/users/me/saved-places/{place_id}` | Access token | Path parameter `place_id` |

Allowed saved place types: `restaurant`, `hotel`, `parking`, `place`.

Save place example:

```json
{
  "place_id": "resource-id",
  "place_type": "restaurant"
}
```

## 4. Restaurants

| Method | Path | Auth | Query or path |
|---|---|---|---|
| GET | `/restaurants` | No | `latitude`, `longitude`, `radius`, `pure_veg`, `veg`, `open_now`, `min_price`, `max_price`, `page`, `limit`, `sort` |
| GET | `/restaurants/{restaurant_id}` | No | Path parameter `restaurant_id` |
| GET | `/restaurants/{restaurant_id}/menu` | No | Path parameter `restaurant_id` |
| GET | `/restaurants/{restaurant_id}/reviews` | No | Path parameter `restaurant_id` |

Restaurant records include `id`, `name`, `description`, `category`, `food_type`, `pure_veg`, `address`, `latitude`, `longitude`, `phone`, `opening_hours`, `price_range`, `images`, `is_active`, and timestamps.

## 5. Hotels and stays

| Method | Path | Auth | Query or path |
|---|---|---|---|
| GET | `/hotels` | No | `latitude`, `longitude`, `radius`, `min_price`, `max_price`, `guests`, `check_in`, `check_out`, `page`, `limit` |
| GET | `/hotels/{hotel_id}` | No | Path parameter `hotel_id` |
| GET | `/hotels/{hotel_id}/rooms` | No | Path parameter `hotel_id` |
| GET | `/hotels/{hotel_id}/availability` | No | Path parameter `hotel_id` |

Hotel types: `hotel`, `lodge`, `dharamshala`, `dormitory`, `homestay`.

## 6. Parking

| Method | Path | Auth | Query or path |
|---|---|---|---|
| GET | `/parking` | No | `latitude`, `longitude`, `radius`, `page`, `limit` |
| GET | `/parking/{parking_id}` | No | Path parameter `parking_id` |
| GET | `/parking/{parking_id}/availability` | No | Path parameter `parking_id` |

Parking availability fields may be `null` or status `unknown` when no verified live operator data exists. Do not present unavailable data as live.

## 7. Rickshaw

| Method | Path | Auth | Body or query |
|---|---|---|---|
| POST | `/rickshaw/estimate` | No | `pickup`, `destination` coordinate objects |
| GET | `/rickshaw/drivers/nearby` | No | `latitude`, `longitude`, `radius` |
| POST | `/rickshaw/requests` | Access token | `pickup`, `destination`, optional ride details |
| GET | `/rickshaw/requests/{request_id}` | Access token | Path parameter `request_id` |

Fare estimate body:

```json
{
  "pickup": {
    "latitude": 19.9975,
    "longitude": 73.7898
  },
  "destination": {
    "latitude": 20.006,
    "longitude": 73.770
  }
}
```

Fare responses are estimates only and include `distance_km`, `estimated_duration_minutes`, `estimated_fare`, `currency`, and `fare_type: "estimated"`.

Ride lifecycle: `searching`, `driver_found`, `accepted`, `arriving`, `trip_started`, `completed`, `cancelled`.

## 8. Bus and public transport

| Method | Path | Auth | Query or path |
|---|---|---|---|
| GET | `/bus/stops` | No | `page`, `limit` |
| GET | `/bus/routes` | No | `page`, `limit` |
| GET | `/bus/routes/{route_id}` | No | Path parameter `route_id` |
| GET | `/bus/routes/{route_id}/status` | No | Path parameter `route_id` |

Supported route concepts include city buses, Kumbh shuttles, and Trimbakeshwar routes. Status values: `scheduled`, `live`, `delayed`, `unknown`. Do not label a route `live` unless the backend has verified live data.

## 9. Places and map discovery

| Method | Path | Auth | Query or path |
|---|---|---|---|
| GET | `/places/nearby` | No | `latitude`, `longitude`, `radius`, `category`, `page`, `limit` |
| GET | `/places/{place_id}` | No | Path parameter `place_id` |

Place categories: `food`, `stay`, `parking`, `transport`, `temple`, `hospital`, `police`, `essential`.

All map results include `latitude` and `longitude`.

## 10. Global search

| Method | Path | Auth | Query |
|---|---|---|---|
| GET | `/search` | No | Required `q`; optional `category`, `latitude`, `longitude`, `radius`, `page`, `limit` |

Results are grouped under `restaurants`, `hotels`, `parking`, `places`, and `bus_routes`.

## 11. Kumbh information

| Method | Path | Auth | Body or path |
|---|---|---|---|
| GET | `/kumbh/updates` | No | `page`, `limit` |
| GET | `/kumbh/updates/{update_id}` | No | Path parameter `update_id` |

Categories: `transport`, `parking`, `route`, `event`, `announcement`, `safety`, `general`.

Only admin-managed information should be presented as official. The backend does not invent official announcements.

## 12. Emergency information

| Method | Path | Auth | Query |
|---|---|---|---|
| GET | `/emergency` | No | `page`, `limit` |

Categories: `medical`, `police`, `fire`, `general`, `lost_found`. Emergency contacts are admin-managed; do not hardcode unverified numbers in the frontend.

## 13. Lost and found

| Method | Path | Auth | Body or query |
|---|---|---|---|
| POST | `/lost-found/lost` | Access token | `description`, `location`, `date_time`, `contact_method`, optional coordinates and `photo_url` |
| POST | `/lost-found/found` | Access token | Same body as lost report |
| GET | `/lost-found` | No | `page`, `limit` |
| GET | `/lost-found/{item_id}` | No | Path parameter `item_id` |

Statuses: `reported`, `matched`, `resolved`.

Example body:

```json
{
  "description": "Blue backpack",
  "location": "Demo parking area",
  "latitude": 19.9975,
  "longitude": 73.7898,
  "date_time": "2026-10-03T10:30:00Z",
  "contact_method": "phone",
  "photo_url": "https://example.com/image.jpg"
}
```

## 14. Bookings

| Method | Path | Auth | Body or query |
|---|---|---|---|
| POST | `/bookings` | Access token | `service_type`, `service_id`, required `start_time`, `end_time`, optional `metadata` |
| GET | `/bookings` | Access token | `page`, `limit` |
| GET | `/bookings/{booking_id}` | Access token | Path parameter `booking_id` |
| POST | `/bookings/{booking_id}/cancel` | Access token | Path parameter `booking_id` |

POST /bookings supports hotel rooms and car parking. Use /rickshaw/requests
for rides. Hotel service_id is the room ID. Times must be in the future.
Statuses: pending, confirmed, completed, cancelled, failed. No payment processing.

Create booking example:

```json
{
  "service_type": "hotel",
  "service_id": "room-resource-id",
  "start_time": "2027-08-03T14:00:00Z",
  "end_time": "2027-08-04T10:00:00Z",
  "metadata": {
    "guests": 2
  }
}
```

## 15. Notifications

| Method | Path | Auth | Body or query |
|---|---|---|---|
| GET | `/notifications` | Access token | `page`, `limit` |
| POST | `/notifications/{notification_id}/read` | Access token | Path parameter `notification_id` |
| POST | `/notifications/read-all` | Access token | No body |

Notification types: `booking`, `transport`, `kumbh_update`, `nearby`, `offer`, `emergency`.

## 16. Businesses

| Method | Path | Auth | Body or path |
|---|---|---|---|
| POST | `/businesses` | Access token | Business registration body |
| GET | `/businesses/mine` | Business owner or admin | Current owner's businesses |
| GET | `/businesses/dashboard` | Business owner or admin | Owner business metrics |
| GET | `/businesses/{business_id}` | Owner or admin | Path parameter `business_id` |
| PATCH | `/businesses/{business_id}` | Owner or admin | Fields to update |

Business categories: `restaurant`, `hotel`, `parking`, `transport`, `local_service`.

Business lifecycle: `pending`, `approved`, `rejected`, `suspended`.

Registration requires `business_name`, `owner_name`, `phone`, `category`, `address`, `latitude`, and `longitude`. Optional fields include `email`, `opening_hours`, `pricing`, `description`, `photos`, and `documents`.

## 17. File uploads

| Method | Path | Auth | Body |
|---|---|---|---|
| POST | `/uploads` | Access token | `multipart/form-data` field `file` |

Allowed file extensions: `jpg`, `jpeg`, `png`, `webp`, `pdf`. Uploads are validated for type and stored in private Google Cloud Storage in production. Never send Google Cloud credentials from the mobile app.

## 18. Admin endpoints

Admin routes require an access token whose role is `admin` or `super_admin`.

| Method | Path | Description |
|---|---|---|
| GET | `/admin/dashboard` | Dashboard counts |
| GET | `/admin/businesses` | List businesses for review; supports `page`, `limit` |
| POST | `/admin/businesses/{business_id}/approve` | Approve business |
| POST | `/admin/businesses/{business_id}/reject` | Reject business |
| POST | `/admin/businesses/{business_id}/suspend` | Suspend business |
| POST | `/admin/kumbh/updates` | Create Kumbh update |
| PATCH | `/admin/kumbh/updates/{update_id}` | Update Kumbh information |
| DELETE | `/admin/kumbh/updates/{update_id}` | Delete Kumbh information |
| POST | `/admin/emergency` | Create emergency contact |
| PATCH | `/admin/emergency/{id}` | Update emergency contact |
| DELETE | `/admin/emergency/{id}` | Delete emergency contact |

## Frontend integration checklist

1. Configure the Base URL once in the API client.
2. Add the Bearer token to protected requests.
3. Handle `401` by refreshing the access token, then retrying once.
4. Render collection pagination from the `pagination` object.
5. Use returned coordinates for map markers; do not infer coordinates from addresses.
6. Treat `unknown`, `null`, and empty arrays as unavailable data, not as live availability.
7. Do not display estimated rickshaw fares as official fares.
8. Do not hardcode emergency numbers or official announcements.
9. Never log passwords, OTPs, JWTs, or upload credentials.
