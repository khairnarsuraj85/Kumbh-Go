# Sentry configuration

## Overview

Sentry should be enabled for the backend and both mobile apps. Each environment should use its own DSN and release naming.

## Back end

The Flask backend can initialize Sentry by environment variables and capture unhandled exceptions, request context and API failures while avoiding sensitive values such as tokens, passwords and secrets.

## Mobile apps

KumbhGo and KumbhGoPartner should initialize Sentry at app startup and capture JS exceptions, unhandled rejections and app-level errors. Sensitive user data should never be sent.

## Recommended env vars

- SENTRY_DSN
- SENTRY_ENVIRONMENT
- SENTRY_RELEASE

## Privacy guardrails

- no passwords
- no JWTs
- no OTP values
- no database credentials
- no cloud service credentials

Values should be masked or omitted before reporting.

## Implemented privacy boundary

All three projects initialize from a configured DSN. The event allowlists discard requests, user identity, breadcrumbs, exception messages and stack locals. Mobile native crash reporting, replay and tracing remain disabled until native privacy filters are implemented. Source maps are not automatically uploaded; keep upload authentication tokens in CI secrets only. The public mobile DSN uses `npm run configure`; API DSN uses the ignored environment.
