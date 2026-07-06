# Bloomii Cloud Backbone (backend)

FastAPI backend that turns the local-first **Bloomii Schematic Sketcher** into a
hybrid local + cloud **hardware intelligence** platform. Scope is strictly
hardware engineering — no marketing, pricing, GTM or investor concerns.

## What it does

| Capability | Endpoint(s) | Azure service |
|---|---|---|
| Project sync (explicit, non-destructive) | `POST /projects/sync`, `GET /projects/{id}` | PostgreSQL / in-memory |
| Artifact storage (dedupe by hash) | `POST/GET /projects/{id}/artifacts` | Blob Storage |
| Ingestion (parse → chunk → index) | `POST /projects/{id}/ingest`, `GET /jobs/{id}` | Functions / Durable Functions + Document Intelligence + AI Search |
| RAG query | `POST /ai/rag/query` | AI Search + Azure OpenAI |
| Hardware agents | `POST /ai/agents/run`, `/ai/design-review`, `/ai/component-research`, `/ai/datasheet-analyze`, `/ai/expert-feedback-analyze` | Azure OpenAI / Foundry |
| MCP (policy-gated) | `POST /mcp/tools/list`, `POST /mcp/tools/invoke` | — |
| Audit | `GET /audit/events` | App Insights + store |
| Health / status | `GET /health`, `GET /cloud/status` | — |

## Local-first design

The backend runs **without any Azure resources**. Every Azure client degrades to
a deterministic fallback:

- Blob → local `.local-blobs/` directory
- AI Search → in-memory keyword search
- Azure OpenAI → deterministic, honest fallback text
- Document Intelligence → UTF-8/plain-text extraction
- Database → in-memory repository
- Queue → in-process background task

This mirrors the frontend's local-first philosophy: cloud is optional.

## Run locally

```pwsh
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt        # or: pip install -e ".[azure,test]"
copy .env.example .env                 # leave Azure values blank for offline mode
uvicorn app.main:app --reload --port 8000
```

Then set the frontend **Cloud → Backend API URL** to `http://localhost:8000`.

## Test

```pwsh
cd backend
pip install pytest httpx
pytest
```

Tests run fully offline (15 tests) exercising sync/conflict, artifact
upload/ingest, RAG, agents, audit and the MCP policy gate.

## Security

- Managed Identity between Azure services (`DefaultAzureCredential`).
- Secrets from Key Vault — never in source or returned to the frontend.
- Entra ID bearer-token validation (`app/auth.py`); dev token for local only.
- Owner/tenant boundary enforced on project sync.
- Every AI + MCP action is audited.
- MCP tools are allow-listed and policy-gated; write tools blocked by default.

See `../security_notes.md` and `../cost_control_notes.md`.
