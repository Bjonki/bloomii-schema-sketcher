# Deployment Checklist

Use this before shipping the Bloomii cloud backbone to a shared/production
environment. Hardware-engineering scope only.

## Pre-deployment

- [ ] Azure OpenAI access approved in the target region; quota confirmed.
- [ ] Resource group created; naming/tagging convention agreed.
- [ ] Postgres admin password stored in a **bootstrap Key Vault** (not in source
      or the parameters file). Reference it from `parameters.dev.json`.
- [ ] `az bicep build --file infra/main.bicep` compiles with no errors.
- [ ] Reviewed `security_notes.md` and `cost_control_notes.md`.

## Infrastructure

- [ ] `az deployment group create ... -f infra/main.bicep` succeeds.
- [ ] Outputs captured (`apiUrl`, `managedIdentityClientId`, endpoints).
- [ ] Managed Identity role assignments present (Blob, Queue, Search x2,
      OpenAI, Cognitive Services, Key Vault Secrets User).
- [ ] Local auth disabled on OpenAI + Document Intelligence.
- [ ] Key Vault `database-url` secret created; purge protection on.

## Backend

- [ ] Backend deployed to App Service (`uvicorn app.main:app`).
- [ ] Ingestion/background Function App deployed.
- [ ] App settings present (from Bicep): storage, search, OpenAI, doc intel,
      Key Vault URL, `DATABASE_URL` Key Vault reference, App Insights, MI client id.
- [ ] `GET /health` returns 200.
- [ ] `GET /cloud/status` shows all intended components `ok`.
- [ ] CORS origins restricted to the real frontend origin(s) — no `*`.
- [ ] Entra ID validation enabled (`AZURE_TENANT_ID` + `AZURE_CLIENT_ID` set);
      `ALLOW_DEV_TOKEN=false` in production.

## Data plane

- [ ] Postgres reachable from the App Service (firewall / VNet).
- [ ] AI Search index strategy decided (per-project index, vector + semantic).
- [ ] Blob container `bloomii-artifacts` exists and is private.
- [ ] Max upload / ingestion / token limits set for the environment.

## Frontend

- [ ] Frontend built (`npm run build`) and deployed.
- [ ] Cloud settings point to the production `apiUrl`.
- [ ] Token-provider hook wired to MSAL (production) — no keys in the client.
- [ ] Verified local-first still works with cloud disabled.

## Smoke test (end-to-end)

- [ ] Sync a project (`POST /projects/sync`).
- [ ] Upload an artifact; confirm dedupe on re-upload.
- [ ] Run ingestion; poll `GET /jobs/{id}` to `succeeded`.
- [ ] RAG query returns grounded citations.
- [ ] Design-review agent returns findings.
- [ ] MCP write tool is **denied** by policy; read tool allowed.
- [ ] Audit events recorded for AI + MCP actions.
- [ ] App Insights shows request + dependency traces.

## Rollback

- [ ] Deployment slots or previous image tag available for the API/Function App.
- [ ] Infrastructure is idempotent (re-run Bicep) — no destructive changes.
