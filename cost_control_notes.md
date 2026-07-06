# Cost Control Notes

The Bloomii cloud backbone is designed so that **cost is opt-in**. The app is
local-first; Azure spend only occurs when you enable cloud and explicitly run
jobs. This document lists every cost lever.

## Guardrails built into the backend

Configured via environment variables (see `backend/.env.example`):

| Setting | Default | Effect |
|---|---|---|
| `MAX_UPLOAD_MB` | 25 | Rejects oversized artifact uploads (413) |
| `MAX_INGESTION_FILES_PER_JOB` | 25 | Caps files parsed/indexed per job |
| `MAX_TOKENS_PER_REQUEST` | 4000 | Caps model completion tokens |
| `RAG_MAX_CONTEXT_CHUNKS` | 8 | Caps retrieved context (fewer tokens) |
| `REQUIRE_BATCH_JOB_CONFIRMATION` | true | Batch jobs need explicit confirmation |
| `DAILY_COST_USD_GUARDRAIL` | (unset) | Surfaced in `/cloud/status` cost banner |
| `COST_GUARDRAIL_WARNING_ONLY` | true | Warn vs. enforce |

## Guardrails in the frontend

- **Cost warning toggle** (Cloud settings): confirm before every paid AI /
  ingestion job.
- Cloud is **disabled by default**; nothing bills until you turn it on.
- The status panel shows the active cost guardrail.

## Model deployment

- **Deployment names are configurable** (`AZURE_OPENAI_DEPLOYMENT`,
  `AZURE_OPENAI_EMBEDDING_DEPLOYMENT`) — point them at cheaper models
  (`gpt-4o-mini`, `text-embedding-3-small`) to reduce spend.
- Model **capacity** (TPM) is a Bicep parameter (`openAiChatCapacity`,
  `openAiEmbeddingCapacity`) — start low (10K) and raise on demand.
- Prefer batch ingestion + embedding to reduce per-call overhead.

## Per-service cost awareness

- **Azure OpenAI**: billed per token. The biggest lever. Use small models, cap
  tokens/context, and cache RAG answers where possible.
- **AI Search**: billed by tier + storage. `basic` is the smallest production
  tier. Watch **index size** — keep chunks lean (1200 chars) and prune stale
  artifacts. `free` tier is fine for prototyping.
- **Document Intelligence**: billed per page. Only parse what you ingest; the
  backend skips re-parsing deduped artifacts.
- **PostgreSQL Flexible Server**: Burstable `B1ms` for dev; stop/scale when idle.
- **App Service / Function App**: `B1` plan for dev; consider Consumption for the
  Function App. Scale to zero where possible.
- **Application Insights**: billed by ingested GB. 30-day retention + sampling
  keeps this small. Turn on sampling for chatty environments.
- **Storage**: cheap; lifecycle-manage old artifact revisions to cool/archive.

## Running with zero AI cost

For development or demos you can run the whole platform with **no paid Azure
services**:

- Leave `AZURE_OPENAI_ENDPOINT` / `AZURE_AI_SEARCH_ENDPOINT` /
  `AZURE_DOCUMENT_INTELLIGENCE_ENDPOINT` blank.
- The backend uses local retrieval + deterministic responses.
- You still exercise the full API, sync, ingestion, jobs, MCP and audit paths.

## Monitoring spend

- Set a **budget + alert** on the resource group in Azure Cost Management.
- Use the `DAILY_COST_USD_GUARDRAIL` banner to remind operators.
- Review App Insights for job volume; each AI job is audited so you can attribute
  cost to projects/actions via `GET /audit/events`.
