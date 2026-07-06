# Azure Architecture — Bloomii Schematic Sketcher

Bloomii is a **local-first hardware-engineering** application. The Azure layer
is an optional intelligence tier layered on top; the app is fully usable with
no cloud at all.

## Topology

```
Browser (Vite + React, TS-strict)
  │  local-first: all engineering state persists to the browser
  │  never holds Azure secrets
  ▼
Bloomii Backend API (FastAPI, App Service / Container App)
  │  owns ALL Azure credentials via Managed Identity + Key Vault
  ├── Blob Storage ............ artifacts (datasheets, exports, packs)
  ├── PostgreSQL .............. shared project + artifact metadata
  ├── Azure AI Search ......... grounded retrieval (RAG)
  ├── Azure OpenAI / Foundry .. chat + embeddings (deterministic fallback)
  ├── Document Intelligence ... datasheet / feedback PDF parsing
  ├── Key Vault ............... secrets (referenced, never returned)
  ├── Job queue ............... ingestion / embedding / agent orchestration
  ├── Application Insights .... traces + metrics
  └── MCP Gateway ............. policy-gated external tool access (DEFAULT DENY)
```

## Capability layers

| Layer | Capabilities | Mode |
| --- | --- | --- |
| Local engineering core | cockpit, rules, FMEA, traceability, revisions, PCB, firmware, test plan, pilot pack | local |
| Data plane | Blob storage, PostgreSQL | cloud |
| AI capabilities | AI Search, embeddings, Azure OpenAI, Document Intelligence, agent orchestrator, datasheet / feedback / test pipelines | hybrid + cloud |
| Gateway | secure MCP gateway | cloud |
| Governance | observability, security, cost controls | cloud |

## Principles baked into the architecture

- **Local-first**: deterministic engineering never depends on the cloud.
- **Cloud adds intelligence, not authority**: AI output is always a proposal.
- **Deterministic rules remain the source of hard blockers.**
- **Secrets never reach the browser** — the backend brokers everything.
- **Every AI + MCP action is audited.**
- **Hardware-only scope** — no manufacturing or certification claims.

See [AZURE_SETUP.md](AZURE_SETUP.md) to connect a backend, and
[CLOUD_POWERED_MODE.md](CLOUD_POWERED_MODE.md) vs
[LOCAL_FIRST_MODE.md](LOCAL_FIRST_MODE.md) for the two operating modes.
