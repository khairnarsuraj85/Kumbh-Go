# KumbhGo API

Flask REST API for the KumbhGo mobile applications. The public API is versioned under `/api/v1` and uses PostgreSQL in deployed environments. Direct local runs default to the SQLite development configuration. The Docker image defaults to production; set `APP_ENV=production` for other deployed environments so production validation is applied.

## Local setup

```powershell
cd "KumbhGo API"
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
python -m flask --app run db upgrade
python -m flask --app run run --port 5000
```

The API runs at `http://localhost:5000`. Use `python -m pytest -q` to run tests and `python -m ruff check .` for lint. `KumbhGo API/.env` is loaded before configuration; existing process environment variables take precedence. Replace the secret placeholders with locally generated random values. Never use the built-in development defaults for a deployment.

The example uses SQLite locally. A reviewed initial Alembic migration is committed.
For PostgreSQL, set DATABASE_URL and run the same upgrade command. The db
hostname in Docker Compose is only usable inside its Docker network.

## Docker

From the repository root, copy the root `.env.example` to `.env` and replace its three placeholders with distinct random values (use URL-safe characters for POSTGRES_PASSWORD). Then run `docker compose up --build`. Stop any local Flask server using port 5000 first. Compose is a development configuration; use the production configuration described below for deployment.

## Production

The Dockerfile uses Gunicorn on Linux and applies migrations before startup.
Production startup requires PostgreSQL, Redis, strong signing secrets, HTTPS
CORS origins and Azure storage. Twilio OTP, Azure uploads, routing and Expo push
adapters are implemented; live verification needs configured external resources.
See [application setup](../docs/KUMBHGO_DELIVERY.md), [Azure configuration](../docs/azure.md) and [verification](../docs/VERIFICATION.md).
