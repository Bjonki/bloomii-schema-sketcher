# Bloomii Dev Deployment Scripts

Three PowerShell scripts drive the dev deployment on Azure. Run them from the
repo root with an authenticated Azure CLI (`az login`).

| Script | Purpose | When to run |
|---|---|---|
| `scripts/bootstrap-azure-dev.ps1` | Creates the bootstrap resource group + Key Vault and stores the PostgreSQL admin password secret. | Once, before the first infra deploy. |
| `scripts/deploy-dev.ps1` | **Infrastructure** deploy (Bicep): identity, storage, Key Vault, Postgres, Search, OpenAI, Doc Intelligence, Container Apps env + apps, ACR, RBAC. | First provision, or when infra changes. |
| `scripts/deploy-app-dev.ps1` | **Backend code rollout**: builds the API image in ACR (`az acr build`) and rolls the container apps onto it at port 8000, then probes `/health`. | After any backend code change. |
| `scripts/deploy-frontend-dev.ps1` | **Frontend rollout**: typecheck + test + `npm run build` (with `VITE_BLOOMII_API_URL` baked in) and uploads `dist/` to a Storage static website. | After any frontend change. |

## ⚠️ Important ordering / gotchas

- **`deploy-dev.ps1` provisions container apps with a public placeholder image**
  (hello-world on port 80). Immediately after an infra deploy you **must run
  `deploy-app-dev.ps1`** to put the real backend image live on port 8000.
  Re-running `deploy-dev.ps1` later will reset the apps to the placeholder — so
  prefer `deploy-app-dev.ps1` for routine backend updates.
- **`deploy-app-dev.ps1` reads `infra/parameters.dev.json`**, so it also applies
  the current `corsOrigins` (frontend URL + localhost) and other params while
  keeping the real image and port 8000. Use it to apply backend config/CORS
  changes without a placeholder reset.
- **Do not pipe the deploy scripts through `| Select-Object` etc.** on Windows —
  `az acr build` streams glyphs that crash the CLI under cp1252. Run them plain.
- **Shared-key storage auth is blocked by policy** in this subscription; the
  frontend script uses Entra ID (`--auth-mode login`) and assigns the caller
  *Storage Blob Data Contributor* on the web storage account.
- **Postgres runs in West Europe** (`postgresLocation` param) because Sweden
  Central had no Burstable capacity; everything else is in Sweden Central.

## Typical first-time sequence

```powershell
./scripts/bootstrap-azure-dev.ps1
./scripts/deploy-dev.ps1 -Deploy       # provision infra (placeholder apps)
./scripts/deploy-app-dev.ps1           # build + roll real backend image
./scripts/deploy-frontend-dev.ps1      # build + host frontend
```

## Post-deploy smoke test

```powershell
$base = "https://bloomii-api-icleuz.salmonhill-f090a234.swedencentral.azurecontainerapps.io"
Invoke-RestMethod "$base/health"
(Invoke-RestMethod "$base/cloud/status").components | Format-Table key,state,detail
```

See `docs/LIVE_SMOKE_TEST_DEV.md` for the full end-to-end test (project sync +
artifact upload) and `docs/DEPLOYMENT_STATUS_DEV.md` for current live status.
