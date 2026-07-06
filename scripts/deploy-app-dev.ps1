<#
.SYNOPSIS
    Build and roll out the real Bloomii backend image onto the Container Apps.

.DESCRIPTION
    Run AFTER the infrastructure deploy (scripts/deploy-dev.ps1) has created the
    Azure Container Registry and the API/worker container apps. This script:
      1. Finds the ACR in the resource group.
      2. Builds the backend image in the cloud (az acr build — no local Docker).
      3. Redeploys the container apps onto the real image at port 8000
         (via the apiImage/workerImage/apiTargetPort Bicep params).
      4. Polls the API /health endpoint until it responds.

.NOTES
    Requires: Azure CLI (az) authenticated. Idempotent.
#>
[CmdletBinding()]
param(
    [string]$ResourceGroup = "rg-bloomii-schematic-dev",
    [string]$DeploymentName = "bloomii-dev",
    [string]$TemplateFile = "infra/main.bicep",
    [string]$ParametersFile = "infra/parameters.dev.json",
    [string]$ImageName = "bloomii-api",
    [string]$ImageTag = "latest"
)

$ErrorActionPreference = "Stop"
function Write-Step($msg) { Write-Host "==> $msg" -ForegroundColor Cyan }

$repoRoot = Split-Path -Parent $PSScriptRoot
Push-Location $repoRoot
try {
    # Avoid a Windows console cp1252 crash when az streams colored build logs
    # (progress-bar glyphs). Force UTF-8 + no color for the az child process.
    $env:PYTHONIOENCODING = "utf-8"
    $env:AZURE_CORE_NO_COLOR = "1"

    Write-Step "Locating Azure Container Registry in '$ResourceGroup'"
    $acr = az acr list -g $ResourceGroup --query "[0].name" -o tsv
    if (-not $acr) {
        throw "No ACR found. Run scripts/deploy-dev.ps1 first so the registry exists."
    }
    $loginServer = az acr show -n $acr --query loginServer -o tsv
    $image = "$loginServer/${ImageName}:${ImageTag}"
    Write-Host "    Registry: $loginServer"

    Write-Step "Building backend image in the cloud (az acr build): $image"
    az acr build --registry $acr --image "${ImageName}:${ImageTag}" --file backend/Dockerfile backend
    if ($LASTEXITCODE -ne 0) { throw "Image build failed." }

    # Resolve the freshly-built manifest digest and deploy by digest. Rolling a
    # container app onto an unchanged tag (e.g. :latest) is a no-op — Container
    # Apps keeps the old revision. Pinning to the immutable @sha256 digest forces
    # a new revision every build so provenance/code changes actually go live.
    Write-Step "Resolving image digest for ${ImageName}:${ImageTag}"
    $digest = az acr repository show -n $acr --image "${ImageName}:${ImageTag}" --query "digest" -o tsv
    if (-not $digest) { throw "Could not resolve image digest after build." }
    $imageRef = "$loginServer/${ImageName}@$digest"
    Write-Host "    Digest: $digest"

    Write-Step "Rolling container apps onto the real image by digest (port 8000)"
    az deployment group create `
        --name $DeploymentName `
        --resource-group $ResourceGroup `
        --template-file $TemplateFile `
        --parameters "@$ParametersFile" `
        --parameters apiImage=$imageRef workerImage=$imageRef apiTargetPort=8000 `
        --query "properties.provisioningState" -o tsv
    if ($LASTEXITCODE -ne 0) { throw "Container app rollout failed." }

    Write-Step "Reading API URL"
    $apiUrl = az deployment group show -n $DeploymentName -g $ResourceGroup `
        --query "properties.outputs.apiUrl.value" -o tsv
    Write-Host "    API URL: $apiUrl"

    Write-Step "Probing $apiUrl/health"
    $ok = $false
    for ($i = 1; $i -le 12; $i++) {
        try {
            $resp = Invoke-RestMethod -Uri "$apiUrl/health" -TimeoutSec 15
            Write-Host "    Health: $($resp | ConvertTo-Json -Compress)" -ForegroundColor Green
            $ok = $true
            break
        } catch {
            Write-Host "    not ready yet (attempt $i/12) — waiting 15s..."
            Start-Sleep -Seconds 15
        }
    }
    if (-not $ok) {
        Write-Host "    API did not respond yet. Check revision logs:" -ForegroundColor Yellow
        Write-Host "      az containerapp logs show -g $ResourceGroup -n <api-app-name> --tail 100"
    }

    Write-Host ""
    Write-Host "Done. Point the frontend Cloud -> Backend API URL at: $apiUrl" -ForegroundColor Green
}
finally {
    Pop-Location
}
