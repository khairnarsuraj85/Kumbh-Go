# KumbhGoPartner source architecture

```text
src/
├── core/                 # API client, runtime config, types and design tokens
├── features/             # partner capabilities grouped by business workflow
│   ├── auth/
│   ├── business/
│   ├── bookings/
│   ├── dashboard/
│   ├── inventory/
│   ├── notifications/
│   ├── analytics/
│   └── support/
├── navigation/           # app-level route composition
└── shared/               # reusable UI and utilities
```

Partner authorization is always enforced by KumbhGo API. Feature screens should call feature services, and feature services should use `core/api/api-client.ts` rather than embedding fetch logic in components.
