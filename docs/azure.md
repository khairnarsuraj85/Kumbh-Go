# Azure readiness

The API supports Azure configuration. No Azure resources have been provisioned or verified with live credentials in this delivery.

## Recommended Azure services

- Azure App Service for the Flask backend
- Azure Database for PostgreSQL for application data
- Azure Storage Account for uploads and blob storage
- Application Insights for logs and monitoring
- Azure Key Vault for secrets management

## Required environment variables

- `APP_ENV=production`
- `DATABASE_URL`: PostgreSQL connection URL
- `SECRET_KEY` and `JWT_SECRET_KEY`: distinct random secrets, at least 32 characters
- `RATELIMIT_STORAGE_URI`: Redis URL for shared rate limiting
- `CORS_ORIGINS`: comma-separated explicit HTTPS origins
- `STORAGE_PROVIDER=azure`
- `AZURE_STORAGE_ACCOUNT_URL`: account URL when using managed identity, or `AZURE_STORAGE_CONNECTION_STRING`
- `AZURE_STORAGE_CONTAINER`: existing private container name

Grant the API identity access to its private container. Configure secrets in deployment settings or Key Vault; never put them in either mobile app.

Optional integrations:
- OTP: `OTP_ENABLED=true`, `OTP_PROVIDER=twilio`, `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_VERIFY_SERVICE_SID`
- Routing: `ROUTING_URL`
- Error reporting: `SENTRY_DSN`, `SENTRY_ENVIRONMENT`, `SENTRY_RELEASE`

The startup validator rejects unsafe production configuration. Apply `python -m flask --app run db upgrade`, then check `/api/v1/health` and `/api/v1/ready`. See [native app setup](KUMBHGO_DELIVERY.md) to build mobile clients against the deployed HTTPS URL.

## Example deployment pattern

```text
React Native apps
    -> KumbhGo API on Azure App Service
    -> PostgreSQL database
    -> Azure Blob Storage
    -> Application Insights
```

## Important note

Live Azure upload, OTP and monitoring checks require provisioned resources and valid credentials. These have not been exercised against a production account.
