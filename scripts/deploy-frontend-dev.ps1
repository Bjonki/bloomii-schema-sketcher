<#
.SYNOPSIS
    Build and deploy the Bloomii frontend to an Azure Storage static website (dev).

.DESCRIPTION
    Typechecks, (optionally) tests, and builds the Vite app with the deployed
    backend URL baked in (VITE_BLOOMII_API_URL), then hosts the static dist/ on a
    dedicated Storage static website and prints the public HTTPS endpoint.

    Storage static website was chosen for a first dev deployment: pure Azure CLI,
    no deployment tokens or GitHub workflow, public HTTPS, trivial to add to CORS,
    and it does NOT touch the backend or its container apps.

.NOTES
    Requires: Node/npm and an authenticated Azure CLI (az login). Idempotent.
    No secrets are committed or printed. The API URL is not a secret.
#>
[CmdletBinding()]
param(
    [string]$ResourceGroup = "rg-bloomii-schematic-dev",
    [string]$Location = "swedencentral",
    [string]$StorageAccount = "",
    [string]$ApiUrl = "https://bloomii-api-icleuz.salmonhill-f090a234.swedencentral.azurecontainerapps.io",
    [switch]$SkipTests
)

$ErrorActionPreference = "Stop"
function Write-Step($msg) { Write-Host "==> $msg" -ForegroundColor Cyan }

$repoRoot = Split-Path -Parent $PSScriptRoot
Push-Location $repoRoot
try {
    Write-Step "Checking Node/npm"
    if (-not (Get-Command npm -ErrorAction SilentlyContinue)) { throw "npm not found. Install Node.js first." }

    # Derive a stable, globally-unique storage account name from the subscription.
    if (-not $StorageAccount) {
        $sub = az account show --query id -o tsv
        $suffix = (($sub -replace '[^a-zA-Z0-9]', '').Substring(0, 8)).ToLower()
        $StorageAccount = "bloomiiweb$suffix"
    }
    Write-Host "    Storage account: $StorageAccount"
    Write-Host "    Backend API URL: $ApiUrl"

    if (-not (Test-Path node_modules)) {
        Write-Step "Installing dependencies (npm ci)"
        npm ci
        if ($LASTEXITCODE -ne 0) { throw "npm ci failed." }
    }

    Write-Step "Typecheck (tsc --noEmit)"
    npm run typecheck
    if ($LASTEXITCODE -ne 0) { throw "Typecheck failed." }

    if (-not $SkipTests) {
        Write-Step "Frontend tests (vitest)"
        npm run test
        if ($LASTEXITCODE -ne 0) { throw "Frontend tests failed." }
    }

    Write-Step "Building frontend (VITE_BLOOMII_API_URL baked in)"
    $env:VITE_BLOOMII_API_URL = $ApiUrl
    npm run build
    if ($LASTEXITCODE -ne 0) { throw "Build failed." }
    if (-not (Test-Path dist/index.html)) { throw "dist/index.html not found after build." }

    Write-Step "Ensuring storage account '$StorageAccount'"
    $exists = az storage account show -n $StorageAccount -g $ResourceGroup --query id -o tsv 2>$null
    if (-not $exists) {
        az storage account create -n $StorageAccount -g $ResourceGroup -l $Location `
            --sku Standard_LRS --kind StorageV2 --min-tls-version TLS1_2 `
            --allow-blob-public-access false --output none
        if ($LASTEXITCODE -ne 0) { throw "Failed to create storage account." }
        Write-Host "    Created."
    } else {
        Write-Host "    Already exists."
    }

    # This subscription blocks shared-key auth, so use Entra ID (AAD) for the
    # data plane. The signed-in user needs Storage Blob Data Contributor.
    Write-Step "Ensuring caller has Storage Blob Data Contributor (AAD data-plane)"
    $scope = az storage account show -n $StorageAccount -g $ResourceGroup --query id -o tsv
    $oid = az ad signed-in-user show --query id -o tsv
    $has = az role assignment list --assignee $oid --scope $scope --role "Storage Blob Data Contributor" --query "[0].id" -o tsv 2>$null
    if (-not $has) {
        az role assignment create --assignee-object-id $oid --assignee-principal-type User `
            --role "Storage Blob Data Contributor" --scope $scope --output none
        Write-Host "    Role assigned. Waiting for RBAC propagation..."
        Start-Sleep -Seconds 30
    } else {
        Write-Host "    Role already assigned."
    }

    Write-Step "Enabling static website (SPA fallback -> index.html)"
    az storage blob service-properties update --account-name $StorageAccount --auth-mode login `
        --static-website --index-document index.html --404-document index.html --output none

    Write-Step "Uploading dist/ to `$web"
    az storage blob upload-batch --account-name $StorageAccount --auth-mode login `
        -d '$web' -s dist --overwrite --output none
    if ($LASTEXITCODE -ne 0) { throw "Upload failed." }

    $webEndpoint = az storage account show -n $StorageAccount -g $ResourceGroup --query "primaryEndpoints.web" -o tsv
    $webEndpoint = $webEndpoint.TrimEnd('/')

    Write-Host ""
    Write-Host "Frontend deployed." -ForegroundColor Green
    Write-Host "    URL: $webEndpoint"
    Write-Host "    Storage account: $StorageAccount ($ResourceGroup)"
    Write-Host ""
    Write-Host "Next: add '$webEndpoint' to the backend CORS_ORIGINS." -ForegroundColor Yellow
}
finally {
    Pop-Location
}
