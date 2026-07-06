# MCP Integration Guide — Bloomii Schematic Sketcher

Bloomii's hardware-intelligence agents access external tools and data through a
**Secure MCP Gateway** — never by connecting arbitrary MCP servers directly. The
gateway enforces **default deny**, allow-lists, per-tool policies, approval for
writes/high-risk calls, rate limits, timeouts, output sanitization, and full
audit logging. Scope is strictly hardware engineering.

> ⚠️ **Public/community MCP servers must be reviewed before use.** Read the
> server's source and permissions, and enable it only with the minimum policy.

## How the gateway works

1. A user, agent, or the Copilot requests a tool call via `POST /mcp/invoke`.
2. The gateway checks: server enabled → tool allow-listed (not block-listed) →
   per-tool policy permits → arguments pass (block list + secret + domain/path
   sandbox) → rate limit → approval (if required).
3. Reads run immediately; **writes and high-risk calls are queued for approval**.
4. Tool output is treated as **untrusted** (possible prompt injection), then
   **sanitized** (secrets redacted, size-capped) and **summarized** before it
   ever reaches an LLM. Full output is referenced, not inlined into prompts.
5. Every call — allowed, denied, approved, rejected — is audited.

## Recommended servers

| Server | Default | Benefits | Risks / notes |
|---|---|---|---|
| **Azure MCP Server** (official Microsoft) | **Enabled · read-only** | List resources, App Service/Function status, AI Search indexes, Storage, logs/metrics | Admin actions (delete, rotate secrets, modify network, deploy, scale) are **blocked** unless an admin approves. |
| **GitHub MCP Server** | **Enabled · read-only** | Read repo files, issues, PRs; link code to hardware revisions | Issue/PR **writes require approval**. Use a scoped PAT stored in Key Vault. |
| **Custom Bloomii Hardware MCP Server** | **Enabled · read-only** | Expose structured hardware context (revision, graph, rules, FMEA, traceability, components, PCB, tests, bring-up, pilot) to external IDE agents | `create_proposed_action` is **proposal-only** — never mutates. |
| Filesystem MCP (reference) | **Disabled** | Local project files for dev | Sandbox to the **project workspace only**. Blocks home dir, system files, `.env`/secret files. Local dev only. |
| Git MCP (reference) | **Disabled** | Local repo history/diffs | Read-only, sandboxed. |
| Fetch/Web MCP | **Disabled** | Controlled technical-doc fetch | **Domain allow-list required** (e.g. `learn.microsoft.com`, `docs.kicad.org`, manufacturer sites). No arbitrary web; new domains need approval. |
| PostgreSQL MCP | **Disabled** | Read-only project DB queries | **Writes blocked by default**. Connection string from Key Vault. |
| Browser/Playwright MCP | **Disabled** | Internal app testing | High risk. Approval required. Disabled by default. |
| KiCad/EDA MCP (future) | **Disabled** | KiCad/SKiDL validation + artifact inspection | Custom server; validate before enabling. |

## Default permissions summary

- **Default deny.** No tool runs unless every gate passes.
- **Read-only** for Azure / GitHub / Bloomii by default.
- **Writes / admin / external fetch / browser** → require approval.
- New servers you register start **disabled** and flagged for review.

## Security warnings

- No arbitrary shell execution, no unrestricted filesystem, no unrestricted web.
- No secrets are returned to agents or placed in prompts/tool results
  (Key Vault references only; outputs are redacted).
- No cloud resource modification, DB writes, or repo writes without approval.
- Treat all MCP output as untrusted — it is sanitized + summarized before an LLM.
- Community/public servers are third-party code: review before enabling.

## Setup notes

1. Configure secrets in **Key Vault** (e.g. `github-mcp-pat`, `database-url`).
   The gateway references them by name — it never stores or returns values.
2. In the app, open **MCP Gateway → Server Registry**, review each server, and
   enable only what you need with the least-privilege policy.
3. Set per-tool policies under **Tool Policies** (permission, confirmation,
   max result size, audit level).
4. Review pending writes under **Approval Queue**; check **Audit Log** regularly.

## Endpoints

`GET /mcp/servers` · `POST /mcp/servers` · `PATCH /mcp/servers/{id}` ·
`GET /mcp/servers/{id}/tools` · `POST /mcp/invoke` ·
`POST /mcp/invocations/{id}/approve` · `POST /mcp/invocations/{id}/reject` ·
`GET /mcp/audit` · `GET /mcp/policies` · `PATCH /mcp/policies/{id}`

The legacy internal tool endpoints (`POST /mcp/tools/list`,
`POST /mcp/tools/invoke`) remain for the built-in read-only project tools.
