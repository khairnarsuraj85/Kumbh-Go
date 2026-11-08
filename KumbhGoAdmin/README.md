# KumbhGo Admin

Secure web control centre for the existing KumbhGo API. This app does not contain backend secrets and does not duplicate business logic.

## Run locally

```powershell
Copy-Item .env.example .env
npm install
npm run dev
```

The development URL is `http://localhost:5174`. Add that exact origin to the backend `CORS_ORIGINS` setting. The API defaults to `http://localhost:5000/api/v1`.

Create an administrator through the backend CLI rather than public registration:

```powershell
cd "KumbhGo API"
python -m flask --app run create-admin
```

## Current scope

- Cookie-backed admin session restoration with access tokens kept only in memory
- Dashboard metrics
- Legacy business approval, rejection and suspension
- Partner application review using backend-enforced status transitions
- Publishing Kumbh updates and emergency contacts
- Responsive desktop/mobile operational UI

The backend remains authoritative for authorization and audit logging. More operational modules should be added only after their dedicated admin API contracts exist.
