# Azure Setup

Connect the Azure backend to unlock cloud intelligence. The app keeps working
local-first at every step — nothing here is required to design hardware.

## Guided setup (recommended)

Open **Cloud Platform → Azure Setup** and follow the 12-step wizard:

1. **Choose environment** — local / dev / prod (informational).
2. **Backend URL** — the Bloomii backend API base URL. Test the connection.
3. **Auth mode** — Entra ID (recommended), dev token, or anonymous (dev only).
4. **Blob Storage** — read-only health check.
5. **Database** — read-only health check.
6. **Azure AI Search** — read-only health check.
7. **Azure OpenAI / Foundry** — verify a chat/embeddings deployment.
8. **Document Intelligence** — verify datasheet/PDF parsing.
9. **Key Vault / Managed Identity** — verify secret brokering.
10. **Test RAG query** — end-to-end retrieval check (fallback answers are fine).
11. **Test agent run** — confirm the hardware design-review agent is reachable.
12. **Finish** — enable cloud. You can turn it off any time.

Every check is **read-only and never-throws**. A "fallback" result means the
pipeline is wired correctly but that specific Azure resource is not provisioned;
the app simply runs that capability locally/deterministically.

## What the frontend stores

Only a `CloudConfig` in your browser: `enabled`, `backendUrl`, `ownerId`, and a
few client-side guardrails. **No Azure keys or secrets are ever stored in the
frontend.** Auth is a short-lived user bearer token validated by the backend.

## Infrastructure

The backend + Azure resources are provisioned via the Bicep templates in
`infra/` (Managed Identity, least-privilege RBAC, Key Vault references,
`disableLocalAuth` on cognitive services). See [SECURITY_MODEL.md](SECURITY_MODEL.md)
and [COST_CONTROL.md](COST_CONTROL.md).
