# Google Cloud staging foundation

`bootstrap-staging.ps1` prepares the non-runtime foundation for KumbhGo staging:

- required Google APIs;
- a dedicated Cloud Run service account;
- a private Cloud Storage upload bucket with public access prevention;
- a regional Docker repository;
- a custom staging VPC/subnet; and
- empty Secret Manager containers for application signing keys and database/Redis URLs.

It deliberately does not create Cloud SQL, Memorystore, Cloud Run, secret values, database users, migrations, DNS, or payment webhooks. Those depend on reviewed sizing, credentials and the resulting private network configuration.

The script is a dry run unless `-Apply` is explicitly supplied:

```powershell
.\infra\gcp\bootstrap-staging.ps1 -ProjectId 'your-project-id'
```

Before applying, authenticate and select an existing billing-enabled project:

```powershell
gcloud auth login
gcloud auth application-default login
gcloud config set project 'your-project-id'
.\infra\gcp\bootstrap-staging.ps1 -ProjectId 'your-project-id' -Region 'asia-south1' -Apply
```

Application Default Credentials are useful for local Google client testing. The deployed API uses its assigned service account and does not need a downloaded service-account key.

Review the displayed project, region and globally unique bucket name before using `-Apply`. The script is designed to be rerun: it checks named resources before creation and reapplies the narrow bucket/secret IAM bindings. It never prints or accepts secret values.

After foundation creation, provision the cost-bearing Cloud SQL and Memorystore staging services with explicit sizing and deletion-protection decisions. Then add secret versions, build the current API image, run its Alembic migration as a one-off job, and deploy a low-scale Cloud Run revision. The acceptance checklist is in [the Google Cloud setup guide](../../docs/GOOGLE_CLOUD_SETUP.md).
