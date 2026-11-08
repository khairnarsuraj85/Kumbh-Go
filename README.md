# KumbhGo Platform

This repository is the consolidated source of truth for the KumbhGo ecosystem:

- KumbhGo API — Flask REST backend
- KumbhGo — customer/traveler mobile app
- KumbhGoPartner — partner/business mobile app
- KumbhGoAdmin — secure operations website

The project is structured so the backend is shared and both mobile apps consume the same API contract, with business ownership enforced server-side.

## Repository structure

```text
Kumbh Mitra/
├── KumbhGo API/
├── KumbhGo/
├── KumbhGoPartner/
├── KumbhGoAdmin/
├── docs/
├── .github/
├── .env.example
├── .gitignore
├── README.md
├── docker-compose.yml
└── .gitattributes
```

## Platform overview

```text
KumbhGo Platform
	├── KumbhGo API (Flask + PostgreSQL + JWT + Redis)
	├── KumbhGo (user/customer application)
	└── KumbhGoPartner (restaurant, hotel, parking and transport partner app)
```

## Backend

The Flask backend lives in the KumbhGo API folder and exposes endpoints under `/api/v1`. It covers authentication, user operations, business management, discovery, bookings, emergency flows, notifications, parking, ride requests, lost & found, and admin controls.

### Local backend run

```powershell
cd "KumbhGo API"
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
python -m flask --app run db upgrade
python run.py
```

## Mobile apps

### KumbhGo

Customer app for travelers, covering search, food, stay, parking, bus, emergency, booking and profile flows.

### KumbhGoPartner

Business app for partners such as restaurant owners, hotels, parking operators, transport services and local service providers.

## Shared API contract

The API contract is documented in:

- [docs/api.md](docs/api.md)
- [Project feature map](docs/FEATURE_MAP.md)
- [Current API, data and authorization map](docs/API_MAP.md)
- [Audit findings and fix report](docs/BUG_REPORT.md)
- [Android install commands and smoke-test checklist](docs/ANDROID_SMOKE_TEST.md)
- [docs/architecture.md](docs/architecture.md)
- [docs/frontend-integration.md](docs/frontend-integration.md)

## Google Cloud readiness and monitoring

- Google Cloud configuration notes: [docs/GOOGLE_CLOUD_SETUP.md](docs/GOOGLE_CLOUD_SETUP.md)
- Sentry setup instructions: [docs/sentry.md](docs/sentry.md)

## Notes

- No production deployment is performed from this repository automatically.
- Secrets such as JWT keys, database credentials and Sentry DSNs must remain in Secret Manager or secure CI secrets.
- The current repo is set up as a clean consolidated foundation for the next iteration of app integration and deployment.

## Native mobile implementation

See [KumbhGo delivery and run instructions](docs/KUMBHGO_DELIVERY.md) for both React Native CLI apps, physical Android USB setup, the partner verification/subscription API, journey drafts, tests, monitoring and explicit remaining limitations.

The [KumbhGO-UI refresh report](docs/KUMBHGO_UI.md) covers the supplied logo, orange/gold branding, Plus Jakarta Sans, persisted light/dark/system themes, Android safe areas and dependency compatibility.

The [mobile design system](docs/UI_DESIGN_SYSTEM.md) documents the synchronized visitor/partner tokens, shared controls, status treatments, and screen coverage from the current UI modernization.
