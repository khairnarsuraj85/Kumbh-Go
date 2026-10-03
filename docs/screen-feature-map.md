# KumbhGo screen and feature map

This is the current implementation map for `kumbh-mitra-main`. Statuses are based on the actual native CLI code, not the older Expo branch.

## Status meanings

- **Wired**: screen calls a feature API and renders success/error/empty states.
- **Shell**: screen exists and has intentional UI, but does not yet load or mutate live data.
- **Contract**: feature API/types exist, but there is no screen in navigation yet.
- **Pending**: capability needs native/provider work before it can be truthful.

## KumbhGo customer app

| # | Screen/tab | UI owner | API owner | Status | Next action |
|---:|---|---|---|---|---|
| 1 | Home | `features/home/HomeScreen.tsx` | `features/kumbh/api/kumbh-api.ts` | Wired | Add authenticated session-aware recommendations |
| 2 | Explore | `features/search/screens/ExploreScreen.tsx` | `features/search/api/search-api.ts` | Wired | Add category filters, radius and location query |
| 3 | Services | `features/discovery/screens/ServicesScreen.tsx` | `features/discovery/api/category-apis.ts` | Shell | Add category cards that navigate to live lists |
| 4 | Help | `features/emergency/screens/HelpScreen.tsx` | `features/emergency/api/emergency-api.ts` | Wired | Render verified contacts and call/directions actions |
| 5 | Auth/login | No screen yet | `features/auth/api/auth-api.ts` | Contract | Add welcome, language, login, OTP and session stack |
| 6 | Profile/settings | No screen yet | `features/profile/api/profile-api.ts` | Contract | Add profile, language and logout flow |
| 7 | Food/restaurants | No screen yet | `features/discovery/api/category-apis.ts` | Contract | Add list/detail screens and capability display |
| 8 | Stays/hotels | No screen yet | `features/discovery/api/category-apis.ts` | Contract | Add stays/detail/room availability screens |
| 9 | Parking | No screen yet | `features/discovery/api/category-apis.ts` | Contract | Add capacity unknown/live states and directions |
| 10 | Rickshaw | No screen yet | `features/rickshaw/api/rickshaw-api.ts` | Contract | Add pickup/destination/fare breakdown/request flow |
| 11 | Bus | No screen yet | `features/discovery/api/category-apis.ts` | Contract | Add routes/stops and live/scheduled/static label |
| 12 | Places/map | No screen yet | `features/discovery/api/category-apis.ts` | Pending | Select map/location provider and native permission package |
| 13 | Bookings | No screen yet | `features/bookings/api/bookings-api.ts` | Contract | Add capability-gated booking list/detail/cancel screens |
| 14 | Notifications | No screen yet | `features/notifications/api/notifications-api.ts` | Contract | Add in-app inbox; push adapter remains pending |
| 15 | Saved places | No screen yet | `features/saved-places/api/saved-places-api.ts` | Contract | Add saved list and authenticated mutation flow |
| 16 | Lost & found | No screen yet | `features/lost-found/api/lost-found-api.ts` | Contract | Add protected report form and status list |
| 17 | Kumbh updates | Home section only | `features/kumbh/api/kumbh-api.ts` | Partial | Add updates list/detail with source and freshness metadata |

## KumbhGoPartner app

| # | Screen/tab | UI owner | API owner | Status | Next action |
|---:|---|---|---|---|---|
| 1 | Dashboard | `features/dashboard/DashboardScreen.tsx` | `features/analytics/api/analytics-api.ts` | Shell | Load server metrics and approval status |
| 2 | Bookings | `features/bookings/screens/BookingsScreen.tsx` | `features/bookings/api/bookings-api.ts` | Shell | Load owned bookings and add accept/reject/complete actions |
| 3 | Services | `features/services/screens/ServicesScreen.tsx` | `features/services/api/services-api.ts` | Shell | Load owned services and capability controls |
| 4 | Notifications | `features/notifications/screens/NotificationsScreen.tsx` | `features/notifications/api/notifications-api.ts` | Shell | Load in-app notifications and read state |
| 5 | Profile | `features/profile/screens/ProfileScreen.tsx` | `features/profile/api/profile-api.ts` | Shell | Load partner identity and logout action |
| 6 | Partner login | No screen yet | `features/auth/api/auth-api.ts` | Contract | Add partner auth stack and role gate |
| 7 | Business onboarding | No screen yet | `features/onboarding/api/onboarding-api.ts` | Contract | Add registration, business type and approval status |
| 8 | Business profile | No screen yet | `features/business/api/business-api.ts` | Contract | Add owned business list/detail/edit screens |
| 9 | Availability | No screen yet | `features/availability/api/availability-api.ts` | Contract | Add open/closed and capacity editor |
| 10 | Requests | No screen yet | `features/requests/api/requests-api.ts` | Contract | Add customer/ride request queue |
| 11 | Offers | No screen yet | `features/offers/api/offers-api.ts` | Contract | Add offer creation only after backend route contract is verified |
| 12 | Support | No screen yet | `features/support/api/support-api.ts` | Contract | Add partner issue submission and status |

## Shared UI/theme map

| Surface | Customer | Partner | Check |
|---|---|---|---|
| Screen safe area | `shared/components/Screen.tsx` | Same | Uses `react-native-safe-area-context` |
| Header hierarchy | `shared/components/ScreenHeader.tsx` | Same | Eyebrow, title and subtitle tokens |
| Card surface | `FeatureCard.tsx` | Same | Shared radius and caption typography |
| Empty/error state | `StateMessage.tsx` | Same | Honest unavailable/session states |
| Navigation | Warm red/orange tab bar | Purple operations tab bar | Separate product identities |
| Typography | `core/theme/theme.ts` | `core/theme/theme.ts` | Shared scale, product-specific colors |
| Location | Service boundary only | Service boundary only | Native permission/provider pending |
| Auth storage | In-memory token only | In-memory token only | Secure persistence and refresh pending |

## Backend ownership

| Domain | Backend module | Customer consumers | Partner consumers |
|---|---|---|---|
| Auth/sessions | `app/routes/auth.py`, `app/services/sessions.py` | Login, OTP, refresh | Partner login, role gate |
| Users | `app/routes/users.py` | Profile, saved places | Partner identity |
| Discovery | `app/routes/public.py`, `app/services/discovery.py` | Food, stays, parking, bus, places, search | Business preview |
| Operations | `app/routes/operations.py` | Rides, bookings, lost & found, notifications | Bookings and requests |
| Businesses | `app/routes/business.py`, `app/services/inventory.py` | Verified listings | Onboarding, profile, services, availability |
| Admin/management | `app/routes/admin.py`, `app/routes/management.py` | Published updates/emergency data | Approval and moderation |
| Uploads | `app/routes/uploads.py` | Future reports/photos | Business documents/photos |

## Highest-priority next sequence

1. Add customer and partner auth stacks with secure token persistence.
2. Add live discovery list/detail screens for food, stays and parking.
3. Add native location permission and radius query state.
4. Add partner onboarding and business approval screens.
5. Add booking and notification screens after session wiring.
6. Add map provider and directions only after provider configuration is selected.
