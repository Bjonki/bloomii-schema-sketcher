# Security Model

## Trust boundaries

- **Browser** holds only local engineering state + a `CloudConfig`. It **never**
  holds Azure secrets. Auth is a short-lived user bearer token.
- **Backend** owns all Azure credentials via **Managed Identity** and
  **Key Vault**. Secrets are referenced, never returned to clients.
- **Azure resources** use least-privilege RBAC; cognitive services run with
  `disableLocalAuth` where supported.

## Authentication

| Mode | Use | Notes |
| --- | --- | --- |
| `entra_id` | production | recommended |
| `dev_token` | local dev | short-lived dev tokens |
| `anonymous` | dev only | **flagged as a security risk** in the platform status |

The platform readiness view **downgrades the Security capability to `degraded`**
when Key Vault is healthy but the backend allows anonymous access.

## Data handling

- MCP + AI outputs are **sanitized**: secret keys, bearer tokens, JWTs, and
  storage account keys are redacted before display or before reaching a model.
- Outputs are scanned for **prompt-injection** markers.
- Artifact uploads are size-capped and de-duplicated by hash.

## Auditability

Every AI request and every MCP invocation produces an **audit event**
(actor, action, resource, outcome, hashed arguments). The MCP audit log is
exportable and is summarized in the full cloud execution pack.

## Non-goals

Bloomii makes **no certification or compliance claims**. Security controls here
protect the engineering workflow; they are not a substitute for a formal
product security assessment. See [HARDWARE_ONLY_SCOPE.md](HARDWARE_ONLY_SCOPE.md).
