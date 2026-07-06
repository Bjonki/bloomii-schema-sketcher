# Azure Setup — Bloomii Cloud Backbone

End-to-end setup for the Azure backbone that powers the Bloomii Schematic
Sketcher. Hardware-engineering scope only.

## Architecture

```
 React/TS app (local-first)                 Azure
 ┌───────────────────────┐        ┌──────────────────────────────────┐
 │  Bloomii Sketcher     │  HTTPS │  App Service (FastAPI API)        │
 │  Cloud settings page  ├───────►│   ├─ /projects /artifacts /ai ... │
 │  (backend URL only)   │  user  │   └─ Managed Identity ────────────┼─┐
 └───────────────────────┘  token │  Function App (ingestion/durable) │ │
                                   └──────────────────────────────────┘ │
                                      │        │        │       │        │ MI (no keys)
                             Blob Storage  AI Search  Azure    Document   │
                             (artifacts)   (RAG)      OpenAI   Intelligence
                                      │                                   │
                             PostgreSQL   Key Vault   App Insights ◄───────┘
                             (metadata)   (secrets)   (observability)
```

The frontend holds **no Azure secrets** — only the backend URL and a short-lived
user token. The backend owns all Azure access via **Managed Identity**.

## Prerequisites

- Azure subscription with permission to create resources + role assignments.
- Azure CLI (`az`) + Bicep (`az bicep install`).
- Quota for Azure OpenAI in your chosen region (request access if needed).
- Python 3.11+ and Node 18+ for building the backend/frontend.

## 1. Provision infrastructure

See [infra/README.md](infra/README.md):

```pwsh
az group create -n bloomii-dev-rg -l eastus2
az deployment group create -g bloomii-dev-rg -f infra/main.bicep -p @infra/parameters.dev.json
```

This creates storage, PostgreSQL, AI Search, Azure OpenAI (chat + embedding
deployments), Document Intelligence, Key Vault, App Insights, the App Service +
Function App, the Managed Identity, and all least-privilege role assignments.

## 2. Deploy the backend

```pwsh
cd backend
az webapp up --name <apiAppName> --resource-group bloomii-dev-rg --runtime "PYTHON:3.11"
# or zip deploy / GitHub Actions — see deployment_checklist.md
```

App settings (storage account, search endpoint, OpenAI endpoint/deployments,
Document Intelligence endpoint, Key Vault URL, DATABASE_URL Key Vault reference,
App Insights connection string, managed identity client id) are set by the Bicep
template — no manual secret entry.

## 3. Create the search index

The backend lazily creates/uses the per-project index name
`bloomii-<projectId>`. For production, create the index schema (vector +
semantic) ahead of time or run an initial ingestion job which upserts documents.

## 4. Connect the frontend

In the app, open **Cloud** → set **Backend API URL** to the `apiUrl` output,
enable cloud, and click **Test connection**. All resource states should show
green in the status panel.

## 5. Verify

- `GET /health` → `{"status":"ok"}`
- `GET /cloud/status` → all configured components `ok`
- Upload an artifact, run **Ingest**, then a **Design review** job.
- Check **Audit** events and Application Insights traces.

## Regions

Pick a region with Azure OpenAI capacity (e.g. `eastus2`, `swedencentral`).
Keep all resources in one region to avoid egress cost and latency.
