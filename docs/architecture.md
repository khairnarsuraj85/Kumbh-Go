# Architecture

## Overview

The KumbhGo platform uses one shared backend API for both customer and partner experiences. The backend handles authentication, authorization, business verification, booking logic, notifications, upload validation and operational data.

## Core flow

```text
KumbhGo user app ────> KumbhGo API ────> PostgreSQL
       │                          │
       └───────────────> Sentry / monitoring

KumbhGoPartner app ───> KumbhGo API ────> PostgreSQL
       │                          │
       └───────────────> Google Cloud Storage / upload validation
```

## Backend responsibilities

- public discovery endpoints for restaurants, hotels, parking and routes
- secure auth and role-based access control
- business profiles and approval workflows
- booking lifecycle and ride requests
- emergency and Kumbh information endpoints
- notification and lost & found support
- upload and storage validation

## Frontend responsibilities

- KumbhGo handles the traveler journey and public service discovery
- KumbhGoPartner handles business onboarding and service operations
- both apps consume the same contracts, not separate APIs

## Security model

- JWT-based sessions
- server-side validation for ownership and permissions
- no authorization logic in the mobile apps
- secrets kept in environment variables
- production hardening should include strict CORS, request validation and rate limiting
