# KumbhGoPartner UI review and refinement

Review date: 2026-10-17
Scope: `KumbhGoPartner/` only. This audit preserves the pre-existing worktree changes. It did not change API behavior, authentication rules, subscriptions, partner types, dependencies, or navigation destinations, and it did not commit or push.

This is a historical UI audit snapshot. Its implementation and remaining-work notes reflect the 2026-10-17 review, before restaurant payment checkout and native store subscription flows were added. Use [FEATURE_MAP.md](FEATURE_MAP.md), [API_MAP.md](API_MAP.md), and [PAYMENTS_SETUP.md](PAYMENTS_SETUP.md) for current cross-app integration status.

## Summary

The partner app already has a central theme and shared controls, but several newer partner screens had drifted into bespoke presentation. The most visible navigation issue was that hidden implementation routes still occupied bottom-tab slots. On the connected Redmi 8, this left uneven spacing and truncated labels. Hidden routes now use `tabBarItemStyle: { display: 'none' }`, while remaining available to programmatic navigation. The visible tab set is readable on the tested 720 × 1520 display.

The welcome role picker now presents all eight business types with the same full-width selection style. Shared selection controls expose radio or checkbox semantics, the shared loading state is used in key entry flows, and subscription information is displayed through one reusable informational card. Partner-specific dashboards and fields remain distinct.

## Screen inventory

Every screen module below was inspected in source, including its navigation or caller, layout, shared controls, and implemented states. “Device checked” is deliberately narrower: only the screens named in the device section were visually inspected on hardware. Unavailable backend states were not simulated.

| Screen / flow | Review notes and outcome |
|---|---|
| `auth/WelcomeAuthScreen.tsx` — welcome, language, business type, sign in, registration, OTP/password flows | Active entry flow. Role choices now share a consistent full-width card; all eight roles remain. Form actions and validation are retained. Welcome and role selection were visually checked on device; login form was displayed but not submitted. |
| `auth/AuthScreen.tsx` — legacy auth screen | Not mounted by active root navigation, which uses `WelcomeAuthScreen`. Retained; no route was added. |
| `onboarding/PartnerOnboardingScreen.tsx` — common partner onboarding | Reviewed step flow, fields, document controls, loading/errors, and status state. Shared loading and subscription presentation applied. |
| `transport/TransportOnboardingScreen.tsx` — auto/cab onboarding | Reviewed transport-specific form and document path. Shared loading and subscription presentation applied; transport fields retained. |
| `onboarding/components/BusinessForm.tsx` — legacy form component | Not called by the active onboarding path; retained. |
| `dashboard/DashboardScreen.tsx` — OTHER dashboard | Reviewed common identity, status, actions, refresh, and subscription presentation. |
| `transport/TransportDashboard.tsx` — auto/cab dashboard | Reviewed availability, requests, verification, subscription, and action hierarchy. Distinct transport data/actions retained. A development-preview dashboard was visually checked. |
| `transport/BusDashboardScreen.tsx` — bus dashboard | Reviewed operator identity, operational summaries, and route/action navigation. |
| `hotel/HotelDashboardScreen.tsx` — hotel dashboard | Reviewed property identity, metrics, actions, verification and subscription presentation. |
| `restaurant/RestaurantDashboardScreen.tsx` — restaurant dashboard | Reviewed restaurant identity, activity, actions, verification and subscription presentation. |
| `parking/ParkingDashboardScreen.tsx` — parking dashboard | Reviewed facility summary, operational actions, verification and subscription presentation. Reservation totals now use the existing business booking API. Redundant service shortcuts were consolidated into the existing facility-services action. |
| `guide/GuideDashboardScreen.tsx` — guide dashboard | Reviewed guide profile, tour/availability actions, status and subscription presentation. |
| `bookings/BookingsScreen.tsx` — supported booking/request list | Reviewed list, detail actions, empty/loading/error and refresh states. Business-specific reservation management remains in its own screen. |
| `services/ServicesScreen.tsx` — general/transport service management | Reviewed shared service navigation, transport availability and request actions. |
| `transport/TransportServicesScreen.tsx` — ride services/requests | Reviewed service/request state and actions; kept existing server-backed behavior. |
| `transport/BusOperationsScreen.tsx` — bus services, routes, vehicles, trips | Reviewed operational forms, selectors, validation and state transitions. Existing business operations retained. |
| `hotel/HotelServicesScreen.tsx` — property, room and inventory management | Reviewed forms, lists, availability, images, loading/errors and actions. |
| `restaurant/RestaurantServicesScreen.tsx` — restaurant and menu management | Reviewed profile, menu categories/items, inventory forms and state handling. Restaurant pickup orders were implemented afterward in the API and both apps; see the migration and rollout notes in `API_MAP.md`. |
| `parking/ParkingServicesScreen.tsx` — facility, capacity, rates, hours and availability | Reviewed fields, selectors, photos, validation and API-dependent states. Informational copy continues to distinguish configured capacity/rates from live occupancy or final charges. |
| `guide/GuideServicesScreen.tsx` — guide profile, tours and availability | Reviewed profile/tour/availability forms and loading/error handling. Pending inquiries are not presented as confirmed bookings. |
| `parking/ParkingReservationsScreen.tsx` — reservation management | Connected to existing `/businesses/{business_id}/bookings` and `/businesses/{business_id}/bookings/{booking_id}/status` routes. It lists only parking records and supports the API's pending/confirmed transitions; preview records are not shown as real reservations. |
| `restaurant/RestaurantOrdersScreen.tsx` — order management | The initial audit found only a future-contract placeholder. It now loads persisted pickup orders and applies API-validated lifecycle transitions; payment stays outside the app. |
| `documents/PartnerDocumentsScreen.tsx` — common verification documents | Reviewed upload/list/status flow and permission/error handling. |
| `transport/TransportDocumentsScreen.tsx` — transport documents | Reviewed partner-specific document requirements and status presentation. |
| `notifications/NotificationsScreen.tsx` — updates | Reviewed list, empty, refresh and mark-read states. Migrated to the shared page, heading, button, loading, message and badge primitives. |
| `profile/ProfileScreen.tsx` — general partner profile | Reviewed identity, status, subscription, appearance, and sign-out/account actions. Shared subscription card applied. |
| `transport/TransportProfileScreen.tsx` — driver/vehicle profile | Reviewed transport identity and profile details, status, appearance and subscription presentation. |
| `shared/components/AppearanceSettings.tsx` — appearance control | Active in both profile paths; reviewed and retained. |

Embedded confirmation dialogs, image/document pickers, form selectors, onboarding progress and error/empty/loading states were reviewed with their owning screens. Photo deletion now asks for confirmation before removing a saved item.

## Main findings and resolutions

| Severity | Finding | Resolution / remaining state |
|---|---|---|
| High | Hidden tab routes reserved visual slots and caused cramped tab labels. | Hidden implementation routes now set `display: 'none'` at the tab-item level. Conditional booking visibility for parking/bus is preserved; routes and programmatic navigation remain. Device checked. |
| High | Business type choices and other selectors used inconsistent compact/full-width treatments, and multi-select options exposed radio semantics. | The eight role options use one consistent full-width pattern. `Choice` supports radio/checkbox semantics and visible selected state; shared option picker labels its group. |
| Medium | Subscription/trial information had separate card layouts across partner types. | Added `PartnerSubscriptionCard` and reused it in dashboards, profiles and non-editable onboarding. It displays current backend state and does not implement checkout. |
| Medium | Loading presentation varied between text headings and screen-specific indicators. | Added/reused the accessible shared `LoadingState` in root/session/workspace and onboarding/guide paths. |
| Medium | Partner-specific dashboards repeated or duplicated actions and status presentation. | Reused common status/subscription patterns while keeping service-specific metrics and actions. Parking dashboard has one facility-services shortcut instead of repeated service tiles. |
| Medium | Notification screen used older visual wrappers and its refresh state was less consistent with the shared system. | Replaced legacy wrapper usage with current shared controls and explicit loading/empty states. |
| Medium | Removing a facility photo had no confirmation. | Added a destructive confirmation before removing the saved photo; photo sizing and card inset now use theme tokens. |
| Low | Several new partner screens used bespoke spacing/media sizing or multi-select choices without explicit semantics. | Applied existing theme card/media tokens and explicit multi-select semantics in reviewed guide/parking/media surfaces. |
| Low | Jest icon mock did not provide the new selection check icon; the changed onboarding test failed. | Added `Check` to the shared icon mock. Full partner test suite now passes. |
| Low | Parking dashboard imported an unused map icon. | Removed the unused import found by lint. |
| Low | ESLint reported 44 redundant `void` annotations around promises in partner callbacks. | Removed the style-only annotations; each promise still runs through the existing error/loading handler. The final lint run has no warnings or errors. |

## Design system and shared components

The existing theme in `src/core/theme/theme.ts` remains the source of truth. This pass added small tokens for inset cards, media thumbnails and loading layout, rather than another theme layer. `src/shared/components/Kit.tsx` now provides the selection semantics and shared loading state used by the refined screens. `PartnerSubscriptionCard.tsx` centralizes subscription display. Existing palette, Plus Jakarta Sans fonts, spacing/radius scales, safe-area page and button/field primitives remain in place. No package was added.

## Files refined in this UI pass

- Theme, primitives and navigation: `src/core/theme/theme.ts`, `src/shared/components/Kit.tsx`, `src/navigation/PartnerTabs.tsx`, `src/navigation/RootNavigation.tsx`.
- Welcome and onboarding: `src/features/auth/screens/WelcomeAuthScreen.tsx`, `src/features/partner/components/PartnerOptionPicker.tsx`, `src/features/onboarding/screens/PartnerOnboardingScreen.tsx`, `src/features/transport/screens/TransportOnboardingScreen.tsx`.
- Shared account/status UI: new `src/shared/components/PartnerSubscriptionCard.tsx`, `src/features/dashboard/DashboardScreen.tsx`, partner dashboards under `hotel/`, `restaurant/`, `parking/`, `guide/`, and `transport/`, plus `src/features/profile/screens/ProfileScreen.tsx` and `src/features/transport/screens/TransportProfileScreen.tsx`.
- State/media UI: `src/features/notifications/screens/NotificationsScreen.tsx`, `src/features/media/components/PartnerPhotoGallery.tsx`, and guide/parking/restaurant surfaces using common media/card/selection tokens.
- Regression coverage: `__tests__/transport-welcome.test.tsx` and `jest.setup.js`.

This list describes UI work only. The worktree already contained unrelated API, visitor-app, partner-feature and documentation changes before this audit; those changes were preserved and are not represented as part of this UI pass.

## Android visual verification

- ADB detected `97a7711a0906`, Redmi 8, Android 10 / API 29, 720 × 1520 at density 320.
- Installed the newly assembled debug APK with `adb install -r` (no app data clear) and launched `com.kumbhgopartner`.
- Visually inspected the fresh welcome screen, all eight business type choices, a login form display, a transport dashboard, profile/appearance, notifications, and a parking operations route. The business type page shows consistent full-width choices, a visible selected state, a reachable back control and an on-screen Continue action at this size. The visible dashboard tab labels fit; the parking/bus tab configuration correctly omits the inapplicable Bookings tab.
- Recent logcat showed the JS bundle running and no fatal exception or unhandled JS exception. Native libraries emitted platform/Gradle deprecation and vendor performance messages unrelated to UI rendering.
- The installed app used development preview data. No staging API/test credentials were supplied. Login/registration submission, live API calls, uploads, maps/tiles, location prompts, booking/order mutations and subscription changes were not claimed or exercised. Hindi/Marathi rendering, keyboard behavior, smaller screens and accessibility services still need dedicated validation.
- Debug APK: `KumbhGoPartner/android/app/build/outputs/apk/debug/app-debug.apk` (177,335,137 bytes). The attached smoke-test guide remains the checklist for backend-connected verification.

## Checks

| Check | Result |
|---|---|
| `npm run typecheck` | Passed (`tsc --noEmit`). |
| `npm test -- --runInBand` | Passed: 11 suites, 46 tests. The first run caught the missing mocked icon; after fixing the test mock, all tests passed. |
| `npm run lint` | Passed with 0 errors and 0 warnings after removing the redundant `void` annotations in partner callbacks. |
| `android\\gradlew.bat assembleDebug` | Passed: `BUILD SUCCESSFUL` (46 seconds; 403 tasks, 24 executed). Gradle reported existing deprecated variant APIs and KSP/Kotlin compatibility warnings. |
| `adb install -r` and launch | Passed on the connected Redmi 8. Existing app data was preserved. |
| `git diff --check` | Passed apart from the existing line-ending normalization warning in visitor-app `src/shared/i18n/i18n.ts`; no partner whitespace error was reported. |

## Remaining issues and follow-up

1. **Support/help:** there is no active support/help screen route in partner navigation. The UI audit did not create one.
2. **Orders:** restaurant order management has no implemented backend route/model/lifecycle. Keep the screen explicit about this gap until the contract is defined.
3. **Parking reservation live verification:** the existing generic business booking list/status routes support parking reservations and are now wired to the partner screen. A staging account/device run is still needed to verify the full flow against persisted records.
4. **Payments and subscriptions:** displayed subscription details are informational. A verified payment provider checkout/callback/refund flow is still required before payment claims or checkout UI.
5. **Push registration:** mobile device token registration and delivery configuration are not connected. Notification list/read UI does not prove push delivery.
6. **Visual coverage:** one Android device and portrait size were available. Test on smaller/large screens, Hindi/Marathi, keyboard-open forms, permission denial, dark theme and accessibility services before release.
No partner type or feature route was removed. The eight existing partner types remain `HOTEL`, `RESTAURANT`, `AUTO_RICKSHAW`, `CAB`, `PARKING`, `BUS`, `TOUR_GUIDE`, and `OTHER`.

## Implementation follow-up (2026-10-28)

Source inspection found that parking reservations were already supported by the API's owner-checked business booking list and status routes, despite the parking screen describing them as unavailable. The partner screen now filters that feed to parking records, exposes the API's valid confirm/decline/complete/cancel actions, and the dashboard displays counts from those returned records. A focused mobile regression test and a backend test for parking ownership/status handling were added.

Verification: partner TypeScript check passed; all 12 partner Jest suites / 47 tests passed; targeted ESLint passed for the changed partner files; the three focused API parking/booking tests passed. ADB currently detects no device, so no live account or staging journey was run. Restaurant orders, provider-backed checkout, mobile push registration and staging verification remain blocked on the contracts/configuration described in [ANDROID_SMOKE_TEST.md](ANDROID_SMOKE_TEST.md).
