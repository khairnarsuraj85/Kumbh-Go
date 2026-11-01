[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)]
    [ValidatePattern('^[a-z][a-z0-9-]{4,28}[a-z0-9]$')]
    [string]$ProjectId,

    [ValidatePattern('^[a-z]+-[a-z]+[0-9]+$')]
    [string]$Region = 'asia-south1',

    [switch]$Apply
)

$ErrorActionPreference = 'Stop'
$serviceName = 'kumbhgo-api-staging'
$serviceAccountName = 'kumbhgo-api-staging'
$serviceAccountEmail = "$serviceAccountName@$ProjectId.iam.gserviceaccount.com"
$networkName = 'kumbhgo-staging'
$subnetName = 'kumbhgo-staging'
$repositoryName = 'kumbhgo-staging'
$bucketName = "$ProjectId-kumbhgo-staging-uploads"
$subnetRange = '10.20.0.0/24'
$apis = @(
    'artifactregistry.googleapis.com',
    'cloudbuild.googleapis.com',
    'compute.googleapis.com',
    'redis.googleapis.com',
    'run.googleapis.com',
    'secretmanager.googleapis.com',
    'servicenetworking.googleapis.com',
    'sqladmin.googleapis.com',
    'storage.googleapis.com'
)
$secretNames = @(
    'kumbhgo-staging-secret-key',
    'kumbhgo-staging-jwt-secret-key',
    'kumbhgo-staging-database-url',
    'kumbhgo-staging-redis-url'
)

function Invoke-Gcloud {
    param([Parameter(Mandatory = $true)][string[]]$Arguments)

    & gcloud @Arguments
    if ($LASTEXITCODE -ne 0) {
        throw "gcloud failed while running: gcloud $($Arguments -join ' ')"
    }
}

function Test-GcloudResource {
    param([Parameter(Mandatory = $true)][string[]]$Arguments)

    & gcloud @Arguments *> $null
    return $LASTEXITCODE -eq 0
}

$plan = [ordered]@{
    project              = $ProjectId
    region               = $Region
    service              = $serviceName
    service_account      = $serviceAccountEmail
    network              = $networkName
    subnet               = "$subnetName ($subnetRange)"
    artifact_repository  = $repositoryName
    private_upload_bucket = "gs://$bucketName"
    empty_secret_containers = $secretNames
    billable_database_or_redis = 'Not created by this foundation step'
}

if (-not $Apply) {
    Write-Output 'Dry run only. The following staging foundation would be created:'
    $plan | ConvertTo-Json -Depth 3
    Write-Output 'Run again with -Apply only after reviewing the project and billing account.'
    exit 0
}

if (-not (Get-Command gcloud -ErrorAction SilentlyContinue)) {
    throw 'Google Cloud CLI is not installed or not available on PATH.'
}

$activeAccount = (& gcloud auth list --filter='status:ACTIVE' --format='value(account)').Trim()
if ($LASTEXITCODE -ne 0 -or -not $activeAccount) {
    throw 'No active Google Cloud account. Run gcloud auth login, then retry.'
}

Invoke-Gcloud @('projects', 'describe', $ProjectId, '--format=value(projectId)')
$billingEnabled = (& gcloud billing projects describe $ProjectId --format='value(billingEnabled)').Trim()
if ($LASTEXITCODE -ne 0 -or $billingEnabled -ne 'True') {
    throw "Billing is not enabled for Google Cloud project $ProjectId."
}

$enableApiArguments = @('services', 'enable') + $apis + @('--project', $ProjectId)
Invoke-Gcloud $enableApiArguments

if (-not (Test-GcloudResource @('iam', 'service-accounts', 'describe', $serviceAccountEmail, '--project', $ProjectId))) {
    Invoke-Gcloud @(
        'iam', 'service-accounts', 'create', $serviceAccountName,
        '--display-name=KumbhGo staging API',
        '--project', $ProjectId
    )
}

if (-not (Test-GcloudResource @('artifacts', 'repositories', 'describe', $repositoryName, '--location', $Region, '--project', $ProjectId))) {
    Invoke-Gcloud @(
        'artifacts', 'repositories', 'create', $repositoryName,
        '--repository-format=docker', '--location', $Region,
        '--description=KumbhGo staging images', '--project', $ProjectId
    )
}

if (-not (Test-GcloudResource @('compute', 'networks', 'describe', $networkName, '--project', $ProjectId))) {
    Invoke-Gcloud @(
        'compute', 'networks', 'create', $networkName,
        '--subnet-mode=custom', '--bgp-routing-mode=regional', '--project', $ProjectId
    )
}

if (-not (Test-GcloudResource @('compute', 'networks', 'subnets', 'describe', $subnetName, '--region', $Region, '--project', $ProjectId))) {
    Invoke-Gcloud @(
        'compute', 'networks', 'subnets', 'create', $subnetName,
        '--network', $networkName, '--range', $subnetRange,
        '--region', $Region, '--project', $ProjectId
    )
}

if (-not (Test-GcloudResource @('storage', 'buckets', 'describe', "gs://$bucketName", '--project', $ProjectId))) {
    Invoke-Gcloud @(
        'storage', 'buckets', 'create', "gs://$bucketName",
        '--location', $Region, '--uniform-bucket-level-access',
        '--public-access-prevention', '--project', $ProjectId
    )
}
Invoke-Gcloud @(
    'storage', 'buckets', 'add-iam-policy-binding', "gs://$bucketName",
    '--member', "serviceAccount:$serviceAccountEmail",
    '--role', 'roles/storage.objectUser', '--project', $ProjectId
)

foreach ($secretName in $secretNames) {
    if (-not (Test-GcloudResource @('secrets', 'describe', $secretName, '--project', $ProjectId))) {
        Invoke-Gcloud @(
            'secrets', 'create', $secretName,
            '--replication-policy=automatic', '--project', $ProjectId
        )
    }
    Invoke-Gcloud @(
        'secrets', 'add-iam-policy-binding', $secretName,
        '--member', "serviceAccount:$serviceAccountEmail",
        '--role', 'roles/secretmanager.secretAccessor', '--project', $ProjectId
    )
}

Write-Output 'Staging foundation created. No secret values, Cloud SQL instance, Redis instance, container image, Cloud Run service, migration job, DNS, or webhook was created.'
Write-Output ($plan | ConvertTo-Json -Depth 3)
