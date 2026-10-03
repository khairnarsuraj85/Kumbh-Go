# Frontend integration guide

## Responsibilities

The frontends must not own authorization business rules. They should call the API and present server responses clearly.

## API client pattern

```text
Screen
  -> hook or state layer
  -> API service
  -> KumbhGo API
```

## Recommended app flow

- app boot loads configuration and environment values
- auth state is resolved from secure storage
- UI requests data through a centralized API client
- errors are surfaced as user-friendly messages
- unexpected failures are sent to Sentry

## Contract expectations

- JSON API responses for all endpoints
- handle 401, 403, 429 and 500 states gracefully
- refresh token flow must be centralized
- avoid hardcoded business logic on device
