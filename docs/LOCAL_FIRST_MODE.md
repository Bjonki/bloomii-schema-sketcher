# Local-First Mode

Bloomii works **fully offline**. Local-first is the default and the foundation;
the cloud is strictly additive.

## What works with no cloud

Everything in the local engineering core:

- Execution cockpit + readiness scoring
- Knowledge graph, design rules, impact analysis
- Traceability, revisions, expert feedback, FMEA
- Electrical budget, enclosure, sensor quality
- Bring-up, compliance pre-check, component mapping
- EDA export, PCB constraints, firmware skeleton
- Telemetry contract, test plan, pilot pack
- Deterministic **test intelligence** and **AI-style local suggestions**
  (from the local analyzer)
- All exports, including the **local execution pack**

State persists to your browser and autosaves.

## How the platform behaves offline

- **Mode indicator:** `Local-first` (shown in the cockpit and Cloud Platform).
- **Hybrid capabilities** (agent orchestrator, datasheet / feedback / test
  pipelines) report `local only` — they run deterministically and are simply
  *enhanced* when the cloud is connected.
- **Cloud-only capabilities** (storage, database, search, OpenAI, doc
  intelligence, MCP, observability) report `not configured` with a one-line
  remediation.
- The **AI Suggestions Inbox** is still populated by the local deterministic
  analyzer, so you always have actionable proposals.
- The **full cloud execution pack** still exports — cloud sections are simply
  omitted with an honest note.

## Why this matters

Deterministic rules remain the **source of hard blockers** whether or not the
cloud is on. Connectivity can never gate your ability to do engineering.

See [CLOUD_POWERED_MODE.md](CLOUD_POWERED_MODE.md) for what changes when you connect.
