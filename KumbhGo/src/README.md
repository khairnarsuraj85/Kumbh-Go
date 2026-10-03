# KumbhGo source architecture

```text
src/
├── core/                 # cross-cutting infrastructure
│   ├── api/              # HTTP client and API errors
│   ├── config/           # environment and runtime configuration
│   ├── theme/            # design tokens
│   └── types/            # shared API/domain types
├── features/             # user journeys grouped by business capability
│   ├── auth/
│   ├── bookings/
│   ├── discovery/
│   ├── emergency/
│   ├── home/
│   ├── lost-found/
│   ├── notifications/
│   └── profile/
├── navigation/           # app-level route composition
└── shared/               # reusable UI components and utilities
```

Screens should call feature hooks/services. Feature services should call `core/api`; UI components should not build URLs or fetch data directly.
