# Security Notes

Security posture for the Bloomii cloud backbone. Hardware-engineering scope only.

## Identity & access

- **Managed Identity everywhere.** The App Service and Function App use a
  user-assigned Managed Identity for all Azure data-plane access (Blob, Queue,
  AI Search, Azure OpenAI, Document Intelligence, Key Vault). No connection keys
  in app settings.
- **Least privilege RBAC.** The identity holds only:
  Storage Blob/Queue Data Contributor, Search Index + Service Contributor,
  Cognitive Services OpenAI User, Cognitive Services User, Key Vault Secrets User.
- **Local auth disabled** on Azure OpenAI and Document Intelligence
  (`disableLocalAuth: true`) — Entra ID only.

## Secrets

- Secrets (e.g. the PostgreSQL connection string) live in **Key Vault** and are
  surfaced to the app via Key Vault references resolved by the Managed Identity.
- **No secrets in source control.** `.env` is git-ignored; `.env.example` ships
  only blank placeholders. `AZURE_CLIENT_SECRET` is for local dev only and must
  never be set in Azure.
- **The frontend holds no Azure secrets.** It stores only the backend URL and an
  owner id in the browser, and sends a short-lived user bearer token.

## Authentication & authorization

- Backend validates **Entra ID** bearer tokens (`app/auth.py`): signature (JWKS),
  audience, issuer, expiry. A static dev token is accepted only when
  `ALLOW_DEV_TOKEN=true` (local dev).
- **Tenant/project boundary.** Project sync enforces the owner id; a mismatched
  owner is rejected (HTTP 403). Entra-authenticated calls are scoped to the
  caller's object id to prevent cross-tenant writes.

## AI & MCP guardrails

- **No paid API calls from the frontend.** All model / Document Intelligence /
  Search calls happen server-side.
- **MCP is policy-gated.** Tools are allow-listed in `app/mcp/registry.py`; every
  invocation runs through `evaluate_policy` first. Write/side-effecting tools are
  **blocked by default** (`MCP_ALLOW_WRITE_TOOLS=false`) and require an approval
  token. There is no path to execute an unregistered tool.
- **Audit logging is mandatory** for AI and MCP actions (`GET /audit/events` +
  Application Insights): actor, action, resource, outcome (allowed/denied/error).

## Network & transport

- HTTPS only (`httpsOnly: true`), TLS 1.2 minimum, FTPS disabled.
- Blob public access disabled; container is private.
- CORS restricted to configured origins — never `*` in production.
- For hardening: place Postgres/Search/Storage behind Private Endpoints + VNet
  integration and disable public network access.

## Input safety

- Upload size capped (`MAX_UPLOAD_MB`) → HTTP 413 on exceed.
- Ingestion file count capped per job.
- Artifact content is hashed (SHA-256) for dedupe and idempotency.
- RAG context is capped (`RAG_MAX_CONTEXT_CHUNKS`) and answers are grounded —
  the system prompt forbids out-of-scope (non-hardware) output and any
  "manufacturing-ready" claim.

## Prompt-injection awareness

Ingested documents (datasheets, expert feedback) are untrusted input. The agent
system prompts constrain scope and instruct the model to answer only from
provided context. Treat model output as **review sketches**, never as approvals
or commands; MCP actions derived from model output still pass the policy gate.

## Data handling

- Artifacts and project metadata are scoped per owner/project.
- Key Vault soft-delete + purge protection enabled.
- Review retention (App Insights 30 days by default; Postgres backups 7 days) for
  your compliance needs.
