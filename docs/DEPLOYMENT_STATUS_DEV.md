# Bloomii Schematic Sketcher — Dev Deployment Status

**Environment:** dev
**Date:** 2026-07-06
**Subscription:** Bjandalfs Solution Engineer Universe (`e735a6ff-…6e9f`)
**Tenant:** `0c5bd670-…a5f1`
**Primary region:** Sweden Central (PostgreSQL in West Europe — see note)

## Status: ✅ LIVE (backend + frontend deployed and verified)

Both tiers are deployed to Azure and passing end-to-end smoke tests.

## Live URLs

| Component | URL |
|---|---|
| **Backend API** | https://bloomii-api-icleuz.salmonhill-f090a234.swedencentral.azurecontainerapps.io |
| **Frontend** | https://bloomiiwebe735a6ff.z1.web.core.windows.net |

## Resource groups

| Group | Contents |
|---|---|
| `rg-bloomii-schematic-dev` | Main platform (Sweden Central); PostgreSQL is in West Europe |
| `rg-bloomii-bootstrap-dev` | Bootstrap Key Vault holding the Postgres admin password |

## Service status (`/cloud/status`)

| Service | Status | Detail |
|---|---|---|
| PostgreSQL (project data) | ✅ ok | `Standard_B1ms`, **West Europe**, connected cross-region |
| Azure OpenAI | ✅ ok | `gpt-5-nano` (GlobalStandard) + `text-embedding-3-small` |
| Document Intelligence | ✅ ok | PDF/datasheet OCR |
| Azure AI Search | ✅ ok | `basic`, index prefix `bloomii` |
| Blob Storage | ✅ ok | `bloomii-artifacts` + per-project containers |
| Key Vault | ✅ ok | via user-assigned managed identity |
| Job queue | ✅ ok | storage queue `bloomii-jobs` |
| Application Insights | ✅ ok | observability |
| MCP gateway | ✅ ok | policy-gated, read-only |
| SignalR | ⚪ unconfigured | optional (expected) |

## Key resources

- Container Apps: `bloomii-api-icleuz` (external ingress, port 8000) + `bloomii-worker-icleuz`
- Container Apps env: `bloomii-cae-dev`; ACR: `bloomiiacricleuzr4`
- Managed Identity: `bloomii-id-dev` (Blob/Queue/Search/OpenAI/DocIntel/KeyVault/AcrPull)
- PostgreSQL: `bloomii-pg-icleuz` (West Europe) + `bloomii` database
- Storage (backend): `bloomiisticleuzr4`; Storage (frontend static site): `bloomiiwebe735a6ff`
- Key Vault: `bloomii-kv-icleuz` (`database-url` secret); Search: `bloomii-search-icleuz`
- OpenAI: `bloomii-openai-icleuz`; Doc Intelligence: `bloomii-docint-icleuz`
- Log Analytics: `bloomii-law-dev`; App Insights: `bloomii-appi-dev`

## Notable decisions / fixes this deployment

- **Hosting → Azure Container Apps** (consumption): the subscription has 0 dedicated App Service quota.
- **PostgreSQL → West Europe:** Sweden Central had no Burstable capacity (`B1ms`/`B2s` both failed `CapacityNotAvailable`). App stays in Sweden Central; cross-region DB connection works via the Key Vault-sourced connection string.
- **Model → `gpt-5-nano`:** `gpt-4o-mini` was deprecated; also fixed the chat call to use `max_completion_tokens` (gpt-5 rejects `max_tokens`+`temperature`).
- **DB wiring:** added a durable `PostgresRepository` (JSONB) so data survives restarts (was in-memory only).
- **Blob container names:** sanitized `proj-<id>` (underscores → hyphens) to satisfy Azure container naming.
- **Frontend default backend URL:** build-time `VITE_BLOOMII_API_URL`; user Cloud Settings override preserved.
- **AI provenance / trust layer:** every AI answer now carries honest provenance and the app cannot silently pass off local/fallback output as live AI (see below).
- **Image rollout by digest:** `deploy-app-dev.ps1` now deploys the freshly-built image by immutable `@sha256` digest. Rolling onto an unchanged `:latest` tag is a no-op in Container Apps (keeps the old revision) — pinning the digest guarantees a new revision every build.
- **Agent Home MVP (R1):** new default landing surface (`agentHome` section) that makes the live Hardware AI Agent the front door — project pulse, live AI status chip (`/ai/verify`), backbone/knowledge status, top blockers, suggested next actions, a prominent agent input, quick prompts, and recent activity. Proposal-only (no silent mutation). Existing Execution Cockpit + Hardware AI Agents pages and all modules preserved. A persist migration moves users off the previous `cockpit` default.
- **Agent Intent Router + `/agents/ask`:** primary conversational assistant ("Ask Bloomii") that deterministically classifies intent, scope-guards out-of-scope requests (no hardware tools/findings/proposals), asks one clarifying question when ambiguous, and routes hardware/product questions to the right specialist — answering in Bloomii's grounded voice. Specialist Agent Runner (Hardware AI Agents page) preserved as the advanced mode. Every answer carries provenance or a deterministic guard; `requireLiveAi` returns 502 instead of a silent fallback. See [AGENT_INTENT_ROUTING.md](AGENT_INTENT_ROUTING.md).

## AI provenance / trust layer

**Goal:** make it impossible for the app to silently answer with local fallback / mock /
deterministic logic while appearing to use real AI.

- **Honest capture, not config-guessing.** `OpenAIClient.chat_detailed()` records whether a
  live Azure OpenAI call *actually* happened (real `resp.id`, real `resp.usage` tokens,
  measured latency) vs. whether the deterministic fallback was used and *why*. Previously the
  "used live model" flag was inferred from config presence and a bare string was returned,
  silently substituting fallback on any exception.
- **Provenance on every response.** RAG results and agent runs carry an `aiProvenance` object
  (`provider`, `modelName`, `deploymentName`, `apiVersion`, `liveModelCall`, `fallbackUsed`,
  `fallbackReason`, `requestId`, token counts, `latencyMs`, `ragUsed`/`searchUsed`,
  `groundedSourcesCount`, `auditEventId`).
- **Live verification endpoint.** `GET /ai/verify` runs a tiny live probe and returns the same
  provenance shape. `GET /ai/verify?requireLive=true` returns **502** (instead of a fallback
  record) when the live call is not genuinely working.
- **`requireLiveAi` option.** RAG/agent requests accept `requireLiveAi` — when set and the live
  call is unavailable/fails, the API returns **502** rather than a disguised fallback answer.
- **Frontend "AI Source" badge.** Every AI answer surface (cloud agent results, local Copilot
  chat) shows a green (live) / amber (fallback) / gray (local) badge, expandable to the full
  provenance. Cloud Settings adds a **Require live AI** toggle and a **Verify live AI** button.
- **Verified live (2026-07-06):** `GET /ai/verify` → `liveModelCall:true`,
  `provider:azure_openai`, `modelName:gpt-5-nano-2025-08-07`, real `chatcmpl-…` requestId,
  29 tokens; `design_review` agent with `requireLiveAi:true` → `liveModelCall:true`.

## Known limitations

- **SignalR** live-progress channel is unconfigured (optional).
- **External MCP servers** transport is a placeholder (custom in-process Bloomii tools work).
- **Service Bus / async queue** not wired — jobs run in-process on the API/worker.
- **Verbose OpenTelemetry HTTP logging** floods container console logs (cosmetic; use Log Analytics for triage).
- **Frontend hosting is a Storage static website** (no custom domain / CDN) — fine for dev.
- Re-running `deploy-dev.ps1` (infra) resets container apps to the placeholder image — use `deploy-app-dev.ps1` for backend rollouts.

## Next recommended tasks

1. Wire Service Bus (or storage-queue worker) so ingestion/agent jobs run out-of-process.
2. Add a small Playwright smoke test for the frontend (no UI/e2e tests exist yet).
3. Quiet the OpenTelemetry/azure-core HTTP debug logging in the backend.

## Security notes

- No secrets in the repo. The Postgres password lives only in `kv-bloomii-bootstrap-dev` and is referenced by `parameters.dev.json` (Key Vault reference, id only).
- Frontend holds no secrets; all Azure credentials are backend-side via managed identity.
- Storage shared-key auth is disabled by policy; data-plane access uses Entra ID.
