# Bloomii Cloud Backbone — Infrastructure (Bicep)

Provisions the Azure resources that power the Bloomii hardware-intelligence
platform. **Hardware engineering scope only.**

## Resources provisioned

| Resource | Purpose |
|---|---|
| User-assigned Managed Identity | Single identity used by the API + Function App for all data-plane access |
| Log Analytics + Application Insights | Observability / distributed tracing |
| Storage account + blob container + queue | Artifact storage + job orchestration |
| Key Vault (RBAC) | Secrets (database URL); referenced from app settings via Managed Identity |
| PostgreSQL Flexible Server + database | Structured project/traceability metadata |
| Azure AI Search | Hybrid / vector retrieval (RAG) |
| Azure OpenAI + 2 deployments | Chat (`gpt-4o-mini`) + embeddings (`text-embedding-3-small`) |
| Document Intelligence (FormRecognizer) | PDF / datasheet / expert-feedback parsing |
| App Service (Linux, Python) | Backend FastAPI API |
| Function App (Linux, Python) | Ingestion + background/Durable jobs |
| Role assignments | Least-privilege RBAC for the Managed Identity |

## Role assignments (least privilege)

The Managed Identity receives exactly these built-in roles:

- **Storage Blob Data Contributor** + **Storage Queue Data Contributor** (storage account)
- **Search Index Data Contributor** + **Search Service Contributor** (search)
- **Cognitive Services OpenAI User** (Azure OpenAI)
- **Cognitive Services User** (Document Intelligence)
- **Key Vault Secrets User** (Key Vault)

Local auth (keys) is disabled on Azure OpenAI and Document Intelligence
(`disableLocalAuth: true`), forcing Entra ID / Managed Identity.

## Deploy

```pwsh
# 1. Create a resource group
az group create -n bloomii-dev-rg -l eastus2

# 2. Provide the Postgres admin password securely. Either edit
#    parameters.dev.json to reference a bootstrap Key Vault secret (recommended)
#    or pass it inline (dev only):
az deployment group create `
  -g bloomii-dev-rg `
  -f infra/main.bicep `
  -p @infra/parameters.dev.json `
  -p postgresAdminPassword=$(Read-Host -AsSecureString 'Postgres password' | ConvertFrom-SecureString -AsPlainText)

# 3. Read the outputs (API URL, identity client id, endpoints)
az deployment group show -g bloomii-dev-rg -n main --query properties.outputs
```

Then deploy the backend code to the App Service and Function App (see
`../deployment_checklist.md`), and point the frontend **Cloud → Backend API URL**
at the `apiUrl` output.

## Cost awareness

The defaults are deliberately small (Burstable Postgres `B1ms`, Search `basic`,
App Service `B1`, model capacity 10K TPM). Scale up only when needed. See
`../cost_control_notes.md`. To reduce cost further in dev you can skip Search /
OpenAI entirely — the backend falls back to local retrieval + deterministic
responses.

## Alternative: Container Apps

The template uses App Service for simplicity. To run the API on **Azure
Container Apps** instead, replace the `apiApp` / `apiPlan` resources with a
`Microsoft.App/managedEnvironments` + `Microsoft.App/containerApps` pair using
the same Managed Identity and `commonAppSettings`. The role assignments are
unchanged.

## Validate locally

```pwsh
az bicep build --file infra/main.bicep   # compiles with no errors
```
