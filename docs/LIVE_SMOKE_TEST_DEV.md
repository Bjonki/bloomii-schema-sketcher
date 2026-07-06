# Bloomii Dev — Live Smoke Test

**Date:** 2026-07-06
**Backend:** https://bloomii-api-icleuz.salmonhill-f090a234.swedencentral.azurecontainerapps.io
**Frontend:** https://bloomiiwebe735a6ff.z1.web.core.windows.net

## Results

| # | Test | Endpoint / action | Result |
|---|---|---|---|
| 1 | Backend health | `GET /health` | ✅ `{"status":"ok","version":"1.0.0"}` |
| 2 | Cloud status | `GET /cloud/status` | ✅ all core services `ok` (see below) |
| 3 | Frontend loads | `GET <frontend>/` | ✅ HTTP 200, `#root` + `<title>` present |
| 4 | CORS preflight | `OPTIONS /health` (Origin=frontend) | ✅ HTTP 200, `Access-Control-Allow-Origin: <frontend>` |
| 5 | Frontend → backend | `GET /health` (Origin=frontend) | ✅ HTTP 200, allow-origin echoes frontend |
| 6 | Project sync (Postgres write) | `POST /projects/sync` | ✅ `cp_5e7add71bc7c`, `syncStatus=synced` |
| 7 | Project read-back (Postgres persistence) | `GET /projects/{id}` | ✅ name + container persisted |
| 8 | Artifact upload (Blob + Postgres) | `POST /projects/{id}/artifacts` | ✅ real blob: `…/proj-cp-5e7add71bc7c/0.1/…-smoke3.md` |
| 9 | Artifact list | `GET /projects/{id}/artifacts` | ✅ count=1 |
| 10 | AI agent (gpt-5-nano) | `POST /ai/agents/run` (design_review) | ✅ genuine non-fallback answer returned |
| 11 | Audit trail | `GET /audit/events?projectId=…` | ✅ 5 events (sync, upload, ai.rag.query, ai.agents.run ×2) |
| 12 | MCP status | `/cloud/status` → mcp | ✅ `ok · policy-gated · read-only` (no external write tools invoked) |
| 13 | Live AI verification | `GET /ai/verify` | ✅ `liveModelCall:true`, `provider:azure_openai`, `gpt-5-nano-2025-08-07`, real `chatcmpl-…` id, 29 tokens |
| 14 | Agent provenance | `POST /ai/agents/run` (`requireLiveAi:true`) | ✅ `aiProvenance.liveModelCall:true`, real requestId + token counts + `auditEventId` |

### `/cloud/status` components

```
storage                ok   bloomii-artifacts
database               ok   configured (PostgreSQL, West Europe)
search                 ok   bloomii
openai                 ok   gpt-5-nano
document_intelligence  ok   PDF/datasheet parsing
keyvault               ok   managed identity
queue                  ok   storage_queue
signalr                unconfigured   optional
appinsights            ok   observability
mcp                    ok   policy-gated · read-only
```

## Genuine Azure usage verified (not just health)

- **PostgreSQL:** project + artifact rows written and read back across requests
  (durable `PostgresRepository`). The container app in Sweden Central connects to
  Postgres in West Europe via the Key Vault-sourced connection string.
- **Blob Storage:** artifact persisted to a real blob URL on `bloomiisticleuzr4`.
- **Azure OpenAI:** the `design_review` agent returned a coherent, context-specific
  answer with **no `[Local fallback]` marker** (the offline path emits that marker),
  indicating `gpt-5-nano` was invoked.

## AI provenance / trust layer verified

The app now proves — rather than asserts — that a live model answered:

- `GET /ai/verify` returned honest provenance from a real probe call:
  `provider:azure_openai`, `liveModelCall:true`, `fallbackUsed:false`,
  `modelName:gpt-5-nano-2025-08-07`, `requestId:chatcmpl-Dycgfn…`, `totalTokens:29`,
  `latencyMs:~5300`, plus an `auditEventId`.
- `POST /ai/agents/run` with `requireLiveAi:true` (`design_review`) returned
  `aiProvenance.liveModelCall:true` with a real `chatcmpl-…` requestId, token counts
  (175 / 4000 / 4175) and an `auditEventId`. With `requireLiveAi` set, the API returns
  **502** rather than a disguised fallback if the live call cannot be made.
- The frontend renders an **AI Source** badge (green live / amber fallback / gray local)
  on every AI answer, and Cloud Settings exposes a **Require live AI** toggle plus a
  **Verify live AI** button that calls `/ai/verify`.

## Cost-impacting tests performed

- One small `design_review` agent call and one RAG query (a few hundred tokens
  total on `gpt-5-nano`). Negligible cost. No ingestion/embedding jobs were run.

## Not tested / out of scope

- **RAG grounded answer with real sources** — requires ingesting an artifact
  (embedding job); the RAG endpoint correctly returned "no indexed artifacts" for
  the un-ingested project.
- **Azure OpenAI token metric confirmation** — token metrics had not aggregated
  within the Azure metric-ingestion delay at test time (agent response is the
  evidence of live inference).
- **Document Intelligence OCR round-trip** — configured and wired; not exercised
  with a binary PDF in this pass.
- **UI interaction / browser console** — no automated browser test; frontend load
  verified via HTTP only.
- **Service Bus / async jobs, SignalR, external MCP transports** — not wired (dev).

## Failures / blockers encountered and fixed

- Artifact upload initially 500'd — `InvalidResourceName` because the per-project
  blob container name contained an underscore (`proj-cp_…`). Fixed by sanitizing
  the container name; re-verified passing (test #8).

## R1 — Agent Home MVP (2026-07-06)

New default landing surface that makes the live Hardware AI Agent the front door.

| # | Test | Action | Result |
|---|---|---|---|
| R1.1 | Deployed bundle | `GET <frontend>/` | ✅ HTTP 200, serves new build `index-IBtCTgwD.js` |
| R1.2 | Default landing | open app | ✅ Agent Home is the default section (store default `agentHome` + persist migration off `cockpit`) |
| R1.3 | Execution Cockpit still reachable | nav → Execution Cockpit | ✅ route preserved; Agent Home header links to it |
| R1.4 | Live AI status chip | `GET /ai/verify` | ✅ `liveModelCall:true`, `azure_openai`, `gpt-5-nano-2025-08-07` → green "Live AI" chip |
| R1.5 | Backbone status | `GET /cloud/status` | ✅ `backend=ok`, `search=ok` → backend + knowledge chips |
| R1.6 | Quick prompt "What should I do next?" | `POST /agents/run` (`engineering_copilot_cloud`) | ✅ `status=needs_review`, `liveModelCall:true`, real `chatcmpl-…` id, 1514 tokens |
| R1.7 | AI Source badge on answer | agent answer render | ✅ `AiSourceBadge` shown with the run's provenance (live/green) |
| R1.8 | Unsynced project affordance | fresh project, cloud on | ✅ "Sync to activate the live agent" shown; run auto-syncs to cloud id (`cp_…`) |
| R1.9 | Cloud-off labeling | cloud disabled | ✅ input disabled + amber notice; local Copilot noted as clearly labeled local |
| R1.10 | Tests / typecheck / build | `npm run typecheck && test && build` | ✅ typecheck clean, 395 tests pass (9 new), build OK |

**Notes / honest limitations:**
- No component-render test harness (no jsdom / testing-library in this repo), so
  Agent Home *rendering* is validated via typecheck + production build + live smoke,
  not a mounted-component unit test. The pure logic (pulse assembly, availability,
  quick-prompt catalog, grounding-context builder) is unit-tested (9 tests).
- Knowledge freshness has no true "last ingest" signal yet; the chip honestly shows
  the AI Search component state ("search online") or "not verified yet" rather than a
  freshness claim (deferred to a later epic).

## Agent Intent Router + `/agents/ask` (2026-07-06)

Primary conversational assistant that classifies intent, scope-guards, and routes.

| # | Test | Action | Result |
|---|---|---|---|
| AR.1 | Out-of-scope guard | `POST /agents/ask` "Give me a pancake recipe?" | ✅ `intent=out_of_scope`, `scopeGuarded=true`, 0 findings, 0 actions, `provider=unknown`, `liveModelCall=false` — warm scope guard, no PCB blockers |
| AR.2 | Hardware readiness routing | `POST /agents/ask` "Are we ready for PCB prep?" (`pcbConstraints.criticalCount=4`) | ✅ `intent=hardware_readiness`, `mode=specialist_review`, `live=true`, finding "4 critical PCB constraint(s) open before PCB prep." |
| AR.3 | Conversational explanation | `POST /agents/ask` "Explain why soil probe ADC protection matters." | ✅ `intent=component_or_datasheet`, `mode=conversational`, `live=true`, 2360-char answer in "Direct answer / Why it matters / …" form; `retrievalProvenance` present |
| AR.4 | `requireLiveAi` guard | `/agents/ask` with `requireLiveAi=true` offline | ✅ 502 (never a silent fallback) — verified by unit test |
| AR.5 | Backend tests | `pytest tests/test_intent_router.py` | ✅ 10 passed (95 backend total) |
| AR.6 | Frontend contract tests | `ask()` parse (routed + scope-guard) | ✅ 2 passed (397 frontend total) |

**Fix during smoke:** gpt-5-nano is a reasoning model; the initial conversational
answer came back empty (completion=1200, all reasoning tokens). Raised the ask
answer budget to `max_tokens_per_request` (4000) + added an empty-answer guard →
re-verified non-empty (2360 chars, completion 3627). Backend redeployed by digest
(revision `0000007`).
