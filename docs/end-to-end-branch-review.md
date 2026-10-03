# End-to-end branch review

Reviewed: `origin/feature/kumbh-mitra-end-to-end`

## Useful work selected

- Mature Flask route and model implementation
- API client timeout and refresh patterns
- Customer home composition: hero, search, quick actions, map, safety and updates
- Discovery, bookings, emergency, lost-and-found and profile screen concepts
- Business-owner route and inventory concepts

## Defects and migration risks

| Finding | Risk | Resolution |
|---|---|---|
| Frontend uses Expo Router and Expo SDK 57 | Cannot run inside the new React Native CLI apps without changing the project foundation | Kept the CLI apps and adapted screens to React Navigation |
| Old UI imports Expo-only icons, gradients, fonts, location, notifications and secure storage | Blind copying would add incompatible or unreviewed native dependencies | Migrated design patterns and API boundaries only |
| Visible branding says Kumbh Mitra | Product naming is inconsistent | Current native UI uses KumbhGo and KumbhGoPartner |
| Marathi/Hindi strings contain mojibake in the old layout | Users would see corrupted localization text | Replaced with explicit UTF-8 translation values in the new i18n boundary |
| Old router paths are embedded in UI components | Routes do not exist in the CLI navigation tree | Customer and partner route composition now lives in `src/navigation` |
| Old home relies on `useResource` and branch-only context | The component cannot be transplanted without its Expo state layer | New screens call the current API client through feature-owned services |
| Map, push, payment and live-provider integrations depend on external configuration | Fake or incomplete integrations would mislead users | Current app shows honest unavailable/configuration states and keeps adapter boundaries |

## Current migration result

- Native customer tabs: Home, Explore, Services, Help
- Native partner tabs: Dashboard, Bookings, Services, Notifications, Profile
- Reference API capabilities remain available through feature services
- No source branch was modified
