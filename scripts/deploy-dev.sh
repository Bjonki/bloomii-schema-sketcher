#!/usr/bin/env bash
# -----------------------------------------------------------------------------
# Deploy the Bloomii Schematic Sketcher dev infrastructure to Azure (Bash).
#
# Runs a what-if preview first, then deploys only after confirmation (or when
# DEPLOY=1). Requires scripts/bootstrap-azure-dev.sh (or the .ps1 equivalent)
# to have created the bootstrap Key Vault + Postgres password secret referenced
# by infra/parameters.dev.json.
#
# Usage:
#   ./scripts/deploy-dev.sh                 # what-if, then prompt
#   DEPLOY=1 ./scripts/deploy-dev.sh        # what-if then deploy, no prompt
#   WHATIF_ONLY=1 ./scripts/deploy-dev.sh   # stop after what-if
# -----------------------------------------------------------------------------
set -euo pipefail

RESOURCE_GROUP="${RESOURCE_GROUP:-rg-bloomii-schematic-dev}"
LOCATION="${LOCATION:-swedencentral}"
TEMPLATE_FILE="${TEMPLATE_FILE:-infra/main.bicep}"
PARAMETERS_FILE="${PARAMETERS_FILE:-infra/parameters.dev.json}"
DEPLOYMENT_NAME="${DEPLOYMENT_NAME:-bloomii-dev}"

# Move to repo root (parent of this script's dir).
cd "$(dirname "$0")/.."

echo "==> Confirming Azure account"
az account show --query "{name:name, id:id}" -o tsv

echo "==> Ensuring resource group '$RESOURCE_GROUP' ($LOCATION)"
az group create --name "$RESOURCE_GROUP" --location "$LOCATION" --output none

echo "==> Running what-if preview (no changes applied)"
az deployment group what-if \
  --name "$DEPLOYMENT_NAME" \
  --resource-group "$RESOURCE_GROUP" \
  --template-file "$TEMPLATE_FILE" \
  --parameters "@$PARAMETERS_FILE"

if [[ "${WHATIF_ONLY:-0}" == "1" ]]; then
  echo "what-if only: stopping before deployment."
  exit 0
fi

if [[ "${DEPLOY:-0}" != "1" ]]; then
  read -r -p "Proceed with deployment to '$RESOURCE_GROUP'? (yes/no) " answer
  if [[ "$answer" != "yes" ]]; then
    echo "Aborted by user. No deployment performed."
    exit 0
  fi
fi

echo "==> Deploying infrastructure (this can take 10-20 minutes)"
az deployment group create \
  --name "$DEPLOYMENT_NAME" \
  --resource-group "$RESOURCE_GROUP" \
  --template-file "$TEMPLATE_FILE" \
  --parameters "@$PARAMETERS_FILE" \
  --output none

echo "==> Deployment outputs"
az deployment group show \
  --name "$DEPLOYMENT_NAME" \
  --resource-group "$RESOURCE_GROUP" \
  --query properties.outputs -o json
