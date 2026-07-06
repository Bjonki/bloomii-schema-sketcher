<#
.SYNOPSIS
    Deploy the Bloomii Schematic Sketcher dev infrastructure to Azure.

.DESCRIPTION
    Creates the target resource group (idempotent), runs a what-if preview, and
    — only after confirmation (or -Deploy) — performs the deployment. Requires
    that scripts/bootstrap-azure-dev.ps1 has already created the bootstrap
    Key Vault + Postgres password secret referenced by parameters.dev.json.

.EXAMPLE
    ./scripts/deploy-dev.ps1              # what-if only, then prompts
    ./scripts/deploy-dev.ps1 -Deploy      # what-if then deploys without prompt
    ./scripts/deploy-dev.ps1 -WhatIfOnly  # stop after what-if

.NOTES
    Requires: Azure CLI (az) already authenticated (az login).
#>
[CmdletBinding()]
param(
    [string]$SubscriptionId = "",
    [string]$ResourceGroup = "rg-bloomii-schematic-dev",
    [string]$Location = "swedencentral",
    [string]$TemplateFile = "infra/main.bicep",
    [string]$ParametersFile = "infra/parameters.dev.json",
    [string]$DeploymentName = "bloomii-dev",
    [switch]$Deploy,
    [switch]$WhatIfOnly
)

$ErrorActionPreference = "Stop"
function Write-Step($msg) { Write-Host "==> $msg" -ForegroundColor Cyan }

# Run from the repo root regardless of where the script is invoked from.
$repoRoot = Split-Path -Parent $PSScriptRoot
Push-Location $repoRoot
try {
    if (-not (Test-Path $TemplateFile))   { throw "Template not found: $TemplateFile" }
    if (-not (Test-Path $ParametersFile)) { throw "Parameters not found: $ParametersFile" }

    Write-Step "Confirming Azure account"
    if ($SubscriptionId) { az account set --subscription $SubscriptionId | Out-Null }
    $acct = az account show -o json | ConvertFrom-Json
    if (-not $acct) { throw "Not logged in. Run 'az login' first." }
    Write-Host "    Subscription : $($acct.name) ($($acct.id))"

    Write-Step "Ensuring resource group '$ResourceGroup' ($Location)"
    az group create --name $ResourceGroup --location $Location --output none
    Write-Host "    Ready."

    Write-Step "Running what-if preview (no changes applied)"
    az deployment group what-if `
        --name $DeploymentName `
        --resource-group $ResourceGroup `
        --template-file $TemplateFile `
        --parameters "@$ParametersFile"

    if ($WhatIfOnly) {
        Write-Host ""
        Write-Host "what-if only: stopping before deployment." -ForegroundColor Yellow
        return
    }

    if (-not $Deploy) {
        Write-Host ""
        $answer = Read-Host "Proceed with deployment to '$ResourceGroup'? (yes/no)"
        if ($answer -ne "yes") {
            Write-Host "Aborted by user. No deployment performed." -ForegroundColor Yellow
            return
        }
    }

    Write-Step "Deploying infrastructure (this can take 10-20 minutes)"
    az deployment group create `
        --name $DeploymentName `
        --resource-group $ResourceGroup `
        --template-file $TemplateFile `
        --parameters "@$ParametersFile" `
        --output none

    Write-Step "Deployment outputs"
    az deployment group show `
        --name $DeploymentName `
        --resource-group $ResourceGroup `
        --query properties.outputs -o json
}
finally {
    Pop-Location
}
