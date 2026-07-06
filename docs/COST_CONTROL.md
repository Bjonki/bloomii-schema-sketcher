# Cost Control

Cloud intelligence is optional and metered. Bloomii is designed so you never pay
for anything unless you explicitly connect and use the cloud.

## Guardrails

- **Cloud master switch** — off by default. When off, there is **zero** cloud
  spend and the app is fully local-first.
- **Daily cost guardrail** — the backend can enforce (or warn on) a daily USD
  limit. The platform status surfaces whether a guardrail is set:
  - `Cost controls: ready` — guardrail enabled (limit + enforce/warn shown).
  - `Cost controls: not configured` — **no guardrail** → remediation suggested.
- **Cost warnings** — the client can warn before submitting paid AI / ingestion
  jobs (`costWarningEnabled`).
- **Upload cap** — artifact uploads are size-limited (`maxUploadMb`).

## Where spend happens

| Capability | Cost driver |
| --- | --- |
| Azure OpenAI / embeddings | tokens per AI request / ingestion |
| Document Intelligence | pages parsed |
| AI Search | index size + queries |
| Blob / PostgreSQL | storage + egress |
| Agent runs / MCP | downstream model + tool calls |

## Recommendations

1. Set a **daily cost guardrail** on the backend before enabling production.
2. Keep **cost warnings on** for paid jobs.
3. Prefer **deterministic local analysis** first; use AI to enhance, not to
   replace, the deterministic engine.
4. Review the **cost/security summary** section of the full cloud execution pack.

The cockpit and Cloud Platform both show cost-guardrail status at a glance.
