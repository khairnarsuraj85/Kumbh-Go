# KumbhGo MVP feature checklist

Source branches reviewed: `origin/feature/kumbh-mitra-app`, `origin/feature/backend-foundation`, and `origin/feature/kumbh-mitra-end-to-end`.

| Feature | Status in reference code | Priority | Next implementation boundary |
|---|---|---:|---|
| Authentication and sessions | Backend implemented; old user UI exists | P0 | Feature auth API, session storage, login/OTP screens |
| User profile and language | Backend implemented; old UI exists | P0 | Profile/settings feature with i18n |
| Location and radius discovery | Backend query support exists; native location pending | P0 | Location service and query object, no fake coordinates |
| Home and quick actions | Old UI exists; new CLI shell started | P0 | Customer home screen and navigation |
| Food | Public restaurant routes and old screens exist | P0 | Restaurants API and feature screens |
| Stays | Hotel, rooms and availability routes exist | P0 | Stays API and capability-aware detail flow |
| Parking | Parking routes exist | P0 | Parking API with unavailable-capacity state |
| Rickshaw | Estimate, nearby drivers and requests exist | P0 | Fare breakdown and ride request service |
| Bus and places | Routes/stops/places routes exist | P0 | Static/live status model and discovery screens |
| Search | Backend search route exists | P0 | Category-aware search service |
| Kumbh updates | Backend public/admin routes exist | P0 | Published/expired metadata in UI |
| Emergency | Backend public/admin routes exist | P0 | Contact/location feature without invented integrations |
| Partner registration and verification | Backend business/admin routes exist | P0 | Onboarding and approval state |
| Partner dashboard and business management | Backend inventory/management routes exist | P0 | Partner feature services and dashboard |
| Bookings | Backend and old user flow exist | P1 | Capability-gated booking service |
| Notifications | Backend and old push observer exist | P1 | In-app notification service; push adapter later |
| Saved places | Backend and old user flow exist | P1 | Session-backed saved-place service |
| Reviews | Model/route support requires review | P1 | Contract boundary and moderation status |
| Offers | Partner product boundary only | P1 | Service interface; no payment assumptions |
| Lost & Found | Backend and old UI exist | P1 | Protected report flow and moderation state |
| Reports/complaints | Backend support requires review | P1 | Report contract and admin status |
| Sentry | Documentation boundary exists; SDK not configured | P0 | Optional DSN adapter with privacy filtering |
| Google Cloud readiness | GCS/Cloud Run environment and bootstrap boundary exists | P0 | Keep secrets in Secret Manager and verify staging |
| Payments | Not implemented | P2 | Payment-provider interface only |
| Crowd intelligence | Not implemented | P2 | Source/updated_at contract only |
| Offline maps and recommendations | Not implemented | P2 | Cache interfaces, no fake live data |

## Rules

- Preserve working reference behavior, but adapt it to React Native CLI.
- A capability must be returned by the backend before the client offers booking, ordering, live availability, or payment.
- Location and live data must carry their source/status and last-updated information.
- P2 items receive interfaces and data contracts only until a real provider is selected.
