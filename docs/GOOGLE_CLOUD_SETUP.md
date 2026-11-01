# KumbhGo Google Cloud backend preparation

The API is prepared for a staged Google Cloud deployment; this document does not claim that cloud resources have been created or verified.

The reviewed foundation bootstrap is in [`infra/gcp`](../infra/gcp/README.md). It defaults to a dry run and does not create cost-bearing database, Redis or runtime services.

## Proposed service mapping

- Flask API container: Cloud Run
- PostgreSQL: Cloud SQL for PostgreSQL
- Rate limiting: Memorystore for Redis using Direct VPC egress
- Uploads and private partner documents: a private Cloud Storage bucket
- Secrets: Secret Manager values exposed to the Cloud Run service
- Container images and builds: Artifact Registry and Cloud Build, or the existing CI system

Keep Cloud Run, Cloud SQL, Memorystore and the bucket in a suitable nearby region where each required service is available. Set budgets and alerts before load testing.

## Runtime configuration

Use a dedicated Cloud Run service account. Grant it only the access it needs, including object create/read/delete access to the selected private bucket and access to the required secrets. Prefer Application Default Credentials from this service identity; do not create or bundle a service-account JSON key for Cloud Storage.

The application configuration includes:

```text
APP_ENV=production
STORAGE_PROVIDER=gcs
GOOGLE_CLOUD_STORAGE_BUCKET=<private-bucket-name>
DATABASE_URL=<Cloud SQL PostgreSQL connection>
RATELIMIT_STORAGE_URI=<Memorystore Redis connection>
CORS_ORIGINS=<explicit HTTPS origins>
```

Supply strong `SECRET_KEY` and `JWT_SECRET_KEY` values through Secret Manager. Preserve those values during a migration if existing JWT sessions must remain valid. Store payment, OTP and store-verification credentials in Secret Manager as well.

The bucket must not be public. Downloads continue through `/api/v1/uploads/{id}`, so the API retains the existing owner/admin checks for private partner documents. The adapter uses a generation-match precondition when creating objects to avoid overwriting an existing key.

## Database migrations and startup

Cloud Run supplies its listening port through `PORT`; `start.sh` now respects it. The API no longer runs Alembic on every production container startup. Before routing traffic to a new revision, execute this once in a controlled Cloud Run Job or equivalent release task:

```text
python -m flask --app run db upgrade
```

Use the same image and production configuration as the API, attach the Cloud SQL connection, and run the job with an identity that can access the database and required secrets. Verify its exit status before promoting the service revision. `RUN_DB_MIGRATIONS=true` remains an explicit development/legacy option and is enabled by local Docker Compose.

## Staging acceptance checks

1. Run the migration job against a new staging database.
2. Deploy one API revision with low maximum instances and verify `/api/v1/health` and `/api/v1/ready`.
3. Test registration, login, refresh and logout from both mobile apps.
4. Upload, retrieve and delete a public photo. Confirm the object exists only in the private bucket.
5. Upload a private partner document. Confirm anonymous and unrelated-user downloads fail while the owner succeeds.
6. Verify Redis-backed rate limiting from more than one API instance.
7. Exercise partner onboarding, restaurant orders, Razorpay webhooks and store subscription callbacks using staging credentials.
8. Point staging app builds at the HTTPS Cloud Run or custom-domain API URL and complete the device smoke test.

No database, bucket, secrets, IAM roles, deployment, migration, DNS or webhook changes were performed as part of the code preparation.
