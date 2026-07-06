<#
.SYNOPSIS
    Bootstrap the Azure prerequisites for a Bloomii Schematic Sketcher dev deployment.

.DESCRIPTION
    Creates (idempotently) a small "bootstrap" resource group and Key Vault that
    hold the PostgreSQL administrator password used by the main infrastructure
    deployment. The main Bicep template references this secret via the
    Key Vault reference in infra/parameters.dev.json.

    This script NEVER prints the secret value. Re-running it will not overwrite
    an existing password secret.

.NOTES
    Requires: Azure CLI (az) already authenticated (az login).
    Idempotent: safe to run multiple times.
#>
[CmdletBinding()]
param(
    [string]$SubscriptionId = "",
    [string]$BootstrapResourceGroup = "rg-bloomii-bootstrap-dev",
    [string]$Location = "eastus2",
    [string]$KeyVaultName = "kv-bloomii-bootstrap-dev",
    [string]$SecretName = "bloomii-postgres-admin-password"
)

$ErrorActionPreference = "Stop"

function Write-Step($msg) { Write-Host "==> $msg" -ForegroundColor Cyan }

function New-StrongPassword {
    # Generates a cryptographically strong password that satisfies PostgreSQL
    # Flexible Server complexity (upper, lower, digit, symbol) using only
    # characters that are safe inside a postgresql:// connection string.
    param([int]$Length = 28)
    $upper  = 'ABCDEFGHJKLMNPQRSTUVWXYZ'
    $lower  = 'abcdefghijkmnpqrstuvwxyz'
    $digits = '23456789'
    $symbol = '-_.~'          # URL-safe, no reserved connection-string chars
    $all    = ($upper + $lower + $digits + $symbol).ToCharArray()

    $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
    function Get-RandChar([string]$set) {
        $b = [byte[]]::new(4); $rng.GetBytes($b)
        $i = [BitConverter]::ToUInt32($b, 0) % $set.Length
        return $set[$i]
    }
    # Guarantee one of each required class, then fill the rest.
    $chars = @((Get-RandChar $upper), (Get-RandChar $lower), (Get-RandChar $digits), (Get-RandChar $symbol))
    for ($i = $chars.Count; $i -lt $Length; $i++) {
        $b = [byte[]]::new(4); $rng.GetBytes($b)
        $chars += $all[[BitConverter]::ToUInt32($b, 0) % $all.Length]
    }
    # Fisher-Yates shuffle so the guaranteed chars are not positionally predictable.
    for ($i = $chars.Count - 1; $i -gt 0; $i--) {
        $b = [byte[]]::new(4); $rng.GetBytes($b)
        $j = [int]([BitConverter]::ToUInt32($b, 0) % ($i + 1))
        $tmp = $chars[$i]; $chars[$i] = $chars[$j]; $chars[$j] = $tmp
    }
    $rng.Dispose()
    return -join $chars
}

# --- Confirm account -------------------------------------------------------
Write-Step "Confirming Azure account"
if ($SubscriptionId) { az account set --subscription $SubscriptionId | Out-Null }
$acct = az account show -o json | ConvertFrom-Json
if (-not $acct) { throw "Not logged in. Run 'az login' first." }
$SubscriptionId = $acct.id
Write-Host "    Subscription : $($acct.name) ($SubscriptionId)"
Write-Host "    Tenant       : $($acct.tenantId)"

# --- Resource group --------------------------------------------------------
Write-Step "Ensuring bootstrap resource group '$BootstrapResourceGroup'"
$rgExists = az group exists --name $BootstrapResourceGroup | ConvertFrom-Json
if (-not $rgExists) {
    az group create --name $BootstrapResourceGroup --location $Location --output none
    Write-Host "    Created."
} else {
    Write-Host "    Already exists."
}

# --- Key Vault -------------------------------------------------------------
Write-Step "Ensuring Key Vault '$KeyVaultName'"
$kvShow = az keyvault show --name $KeyVaultName --resource-group $BootstrapResourceGroup -o json 2>$null
if (-not $kvShow) {
    # enabled-for-template-deployment is REQUIRED so the main deployment can
    # resolve the password via the Key Vault reference in parameters.dev.json.
    az keyvault create `
        --name $KeyVaultName `
        --resource-group $BootstrapResourceGroup `
        --location $Location `
        --enabled-for-template-deployment true `
        --output none
    if ($LASTEXITCODE -ne 0) { throw "Failed to create Key Vault '$KeyVaultName'." }
    Write-Host "    Created."
} else {
    Write-Host "    Already exists."
}

$kvId = az keyvault show --name $KeyVaultName --resource-group $BootstrapResourceGroup --query id -o tsv

# --- Grant caller data-plane access (RBAC-enabled vaults) -------------------
# New vaults in this tenant default to RBAC authorization, so the signed-in
# principal needs "Key Vault Secrets Officer" before it can set a secret.
Write-Step "Ensuring caller can manage secrets (Key Vault Secrets Officer)"
$callerOid = az ad signed-in-user show --query id -o tsv 2>$null
if (-not $callerOid) { $callerOid = (az account show -o json | ConvertFrom-Json).user.name }
$existingRole = az role assignment list --assignee $callerOid --scope $kvId `
    --role "Key Vault Secrets Officer" --query "[0].id" -o tsv 2>$null
if (-not $existingRole) {
    az role assignment create `
        --assignee-object-id $callerOid `
        --assignee-principal-type User `
        --role "Key Vault Secrets Officer" `
        --scope $kvId --output none
    if ($LASTEXITCODE -ne 0) { throw "Failed to assign 'Key Vault Secrets Officer' to caller." }
    Write-Host "    Role assigned. Waiting for RBAC propagation..."
} else {
    Write-Host "    Role already assigned."
}

# --- Secret ----------------------------------------------------------------
Write-Step "Ensuring secret '$SecretName'"
$existing = az keyvault secret show --vault-name $KeyVaultName --name $SecretName -o json 2>$null
if ($existing) {
    Write-Host "    Secret already exists — leaving it unchanged."
} else {
    # Generate a strong, connection-string-safe password (no reserved URL chars).
    $password = New-StrongPassword -Length 28
    $set = $false
    for ($attempt = 1; $attempt -le 6; $attempt++) {
        az keyvault secret set --vault-name $KeyVaultName --name $SecretName --value $password --output none 2>$null
        if ($LASTEXITCODE -eq 0) { $set = $true; break }
        Write-Host "    RBAC not propagated yet (attempt $attempt) — retrying in 15s..."
        Start-Sleep -Seconds 15
    }
    # Best-effort scrub of the local variable.
    $password = $null
    [System.GC]::Collect()
    if (-not $set) { throw "Failed to set secret after retries (RBAC propagation or permissions)." }
    Write-Host "    Secret created (value not displayed)."
}

# --- Emit non-secret identifiers for parameters.dev.json -------------------
Write-Host ""
Write-Host "Bootstrap complete. Use these NON-SECRET values in infra/parameters.dev.json:" -ForegroundColor Green
Write-Host "    SUBSCRIPTION_ID : $SubscriptionId"
Write-Host "    BOOTSTRAP_RG    : $BootstrapResourceGroup"
Write-Host "    BOOTSTRAP_KV    : $KeyVaultName"
Write-Host "    Key Vault Id    : $kvId"
Write-Host "    Secret name     : $SecretName"
