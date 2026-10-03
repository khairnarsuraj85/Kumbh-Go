# Backend feature ownership map

The current backend implementation is preserved under its stable route/model/service modules while the API is consolidated around these product capabilities:

| Product feature | Current implementation | Contract |
|---|---|---|
| Auth and sessions | `routes/auth.py`, `services/sessions.py`, `models/security.py` | JWT, refresh, logout, OTP |
| Users and saved places | `routes/users.py`, `models/entities.py` | Profile and saved places |
| Discovery | `routes/public.py`, `services/discovery.py`, `models/catalog.py` | Restaurants, hotels, parking, places, bus, search |
| Rickshaw and bookings | `routes/operations.py`, `services/inventory.py` | Fare estimates, ride requests, bookings |
| Kumbh and emergency | `routes/public.py`, `routes/management.py` | Published public data and admin management |
| Notifications | `routes/operations.py`, `services/notifications.py` | In-app notification contract |
| Lost and found | `routes/operations.py` | Protected reports and status |
| Business and partner | `routes/business.py`, `routes/uploads.py` | Ownership, onboarding, inventory and uploads |
| Admin | `routes/admin.py` | Verification, moderation and management |

This map prevents a duplicate `app/features` implementation from competing with the working route modules. New code should be added to the owning module or extracted only when a real shared boundary is needed.

## Data integrity rules

- Businesses are visible as verified only when the backend approval state is verified.
- Availability and capacity are returned only when supplied by the business or an approved source.
- Fare estimates expose configured estimate inputs and must not be presented as legal fixed fares.
- Live, scheduled, static and unavailable data states remain distinguishable.
- Admin mutations should remain auditable as the moderation surface grows.
