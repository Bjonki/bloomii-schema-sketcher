# Bloomii Agent-First UX Redesign Brief

**Status:** Draft for review — informs the revision of Epics 42–49 *before* implementation.
**Date:** 2026-07-06
**Author:** Product / UX (working brief)
**Scope:** Hardware-only. Frontend + backend are live on Azure (Azure OpenAI `gpt-5-nano`, AI Search, PostgreSQL, Blob Storage, Document Intelligence, Key Vault, App Insights, MCP gateway). The AI provenance / trust layer (`/ai/verify`, `aiProvenance`, `requireLiveAi`, AI Source badge) is deployed.

> **Note on Epics 42–49:** the original epic definitions are not stored in this repository. Section 10 proposes an agent-first *re-sequencing* mapped to the capabilities in this brief and the app's real modules. Reconcile the names/numbers with the authoritative backlog before sprint planning.

---

## 1. UX North Star

Bloomii should feel like a **calm, expert hardware studio with an AI engineer sitting beside you**. The user states an outcome in plain language — *"Are we ready for expert review?"*, *"Turn this datasheet into design updates,"* *"What's the safest next step?"* — and Bloomii responds by reading the live project state, retrieving grounded Bloomii knowledge, explaining the real blockers with evidence, and **proposing** a small set of safe, cited next actions the user approves before anything changes. The dense engineering modules never disappear — they become the **deep detail behind the agent's reasoning**, one click away — but the default experience is a guided conversation that always shows its work, never mutates the design silently, and moves the project forward one reviewable stage at a time.

---

## 2. Current UX Diagnosis

### What works well
- **Genuine depth.** ~40 engineering surfaces (Architecture, BOM, Pin Map, FMEA, Electrical Budget, PCB Constraints, Traceability, Pilot Pack, Compliance, EDA Export, etc.) give real hardware substance most "AI hardware" tools lack.
- **The Execution Cockpit** already frames the right mental model: readiness, blockers, next hardware actions. It is the closest thing to an agent home today.
- **Proposal-only agent + provenance.** The Hardware AI Agents orchestrator is grounded, cited, audited, proposal-only, and now carries honest `aiProvenance` (live vs. fallback, tokens, model, sources). This is the strongest foundation to build the whole UX around.
- **Stage/revision spine exists.** Revisions, Expert Review, Pilot Pack, Compliance, Traceability already encode a stage-gated lifecycle.

### What feels too module-heavy
- **One flat sidebar with ~40 peers.** Every capability has equal visual weight, so the user must already know hardware process to navigate. Cognitive load scales linearly with features.
- **No "where do I start?" answer.** The cockpit competes with 39 other items instead of being the front door.
- **Capabilities are nouns, not outcomes.** "PCB Constraints," "Telemetry Contract," "Sensor Quality" describe *artifacts*, not *what the user is trying to achieve*.

### Where the agent currently feels secondary
- **"Hardware AI Agents" is item #41** in the sidebar — a destination you visit, not the spine you work through.
- **Two assistants compete.** The local rule-based **Copilot** (offline, frontend-only) sits above the real cloud agent, diluting the "which AI is the real one?" story. (Recommend sunset — see §10.)
- **Insights are siloed.** FMEA impact, design-rule results, retrieval sources, and provenance live in separate panels rather than surrounding the agent's answer.

### Risks as more epics are added
- **Dashboard sprawl.** Each new epic adds another sidebar peer → the product trends toward a powerful-but-cold engineering dashboard.
- **Trust dilution.** More surfaces that can show AI output = more places to accidentally present fallback/mock as real. The provenance layer must be *systemic*, not per-panel.
- **Process knowledge tax.** Without an agent-led path, only hardware-literate users can succeed, capping the addressable audience.
- **Navigation debt.** A flat 40→50 item list becomes unmaintainable and untestable.

---

## 3. New Product Interaction Model

**The core loop:**

```
Intent → Agent reasoning → Evidence / provenance → Proposal → User approval → Commit → Stage progress
```

```mermaid
flowchart LR
    A[Intent<br/>plain-language goal] --> B[Agent reasoning<br/>read state + retrieve knowledge]
    B --> C[Evidence / provenance<br/>sources, citations, live-model proof]
    C --> D[Proposal bundle<br/>safe, cited, scoped actions]
    D --> E{User approval}
    E -->|Approve| F[Commit<br/>apply to project/revision + audit]
    E -->|Reject / edit| B
    F --> G[Stage progress<br/>gate check + next suggested step]
    G --> A
```

**How it works in the app:**
1. **Intent.** The user types a goal (or taps a quick prompt) in the central agent input on Agent Home. Intent may target the whole project, a revision, an upload, or a stage gate.
2. **Agent reasoning.** The backend orchestrator gathers grounding: read-only project context snapshot + Azure AI Search retrieval over the Knowledge Lake, scoped to the cloud project. It never fabricates — unsupported claims are labeled `ASSUMPTION:`.
3. **Evidence / provenance.** The response *always* surfaces the AI Source badge (live/fallback/local), retrieved sources with citations `[n]`, rule/FMEA checks, and affected artifacts. No answer without visible grounding.
4. **Proposal.** The agent emits a **proposal bundle**: a small set of typed, cited proposed actions (add FMEA item, tighten a PCB constraint, add a test case, open Rev 0.2, generate a pack). Nothing mutates yet.
5. **User approval.** The user approves/edits/rejects each action (or the whole bundle). Approvals and rejections are audited.
6. **Commit.** Approved actions convert into local project records (and cloud-synced state), each stamped with provenance + source citations.
7. **Stage progress.** After commit, the agent re-evaluates the current stage gate and proposes the next safe step, closing the loop.

**Invariant:** the agent *guides and proposes*; the user *approves and commits*. There is no path where the agent silently changes project state.

---

## 4. Recommended Information Architecture

Collapse ~40 flat items into **8 outcome-oriented groups**. The first six are the everyday agent-led path; the last two hold depth and configuration.

| Group | Purpose | Contains (existing sections mapped) |
|---|---|---|
| **Agent Home** | The front door. Intent input + project pulse. | New landing (replaces Cockpit as primary); absorbs Execution Cockpit summary, AI Reasoning entry point |
| **Work Queue** | One prioritized list of everything awaiting a decision. | New surface aggregating proposals, uploads, sync, smoke tests, expert feedback, gates, exports |
| **Review & Commit** | Approve agent proposals and commit changes. | Review Pack, Decisions, Impact Analysis (as approval context), proposal review UI |
| **Uploads** | Bring evidence in and let the agent process it. | Datasheet Intelligence, Expert Feedback Import, Brief Import, Knowledge Lake ingest |
| **Stage Gates** | Progress the project through safe hardware stages. | Revisions, Expert Review, Pilot Pack, Compliance, Traceability, readiness/gate checks |
| **Exports** | Produce outcome packs for downstream partners. | Export, EDA Export, Review Pack export, PCB designer / manufacturing packs |
| **Advanced Engineering** | Full-depth modules, unchanged, one click from any agent answer. | Overview, Brief, Architecture, Blocks, Connections, Canvas, BOM, Pin Map, Test Points, Validation, Component Mapping, PCB Constraints, Firmware, Telemetry Contract, Test Plan, FMEA, Electrical Budget, Enclosure/Mechanical, Sensor Quality, Bring-Up, Knowledge Graph, Design Rules, Test Intelligence, AI Reasoning |
| **Cloud / Knowledge / Admin** | Configure the backbone and prove trust. | Cloud, Knowledge Lake (manage), MCP Gateway, Cloud Platform / status, `/ai/verify` |

**Modules that move under Advanced Engineering** (they stay fully accessible, but stop competing for top-level attention): Overview, Brief, Architecture, Blocks, Connections, Canvas, BOM, Pin Map, Test Points, Validation, Component Mapping, PCB Constraints, Firmware, Telemetry Contract, Test Plan, FMEA, Electrical Budget, Enclosure, Sensor Quality, Bring-Up, Knowledge Graph, Design Rules, Impact Analysis, Test Intelligence, AI Reasoning.

**Sunset:** the local rule-based **Copilot** (`copilot2`) — replaced by the live Hardware AI agent as the single assistant (see §10, Epic R8).

**Principle:** Advanced Engineering is *linked to from the agent's evidence*, not hunted for in a sidebar. Clicking a citation, an affected artifact, or a rule check deep-links into the exact module.

---

## 5. Recommended Main Layout

A **three-zone agent workspace**. Left = context, center = conversation/work, right = evidence/actions.

### Left — Project Context rail
- **Purpose:** Always-on answer to "what am I working on and how healthy is it?"
- **Content:** Project name, current revision + stage, live AI status chip, knowledge-sync freshness, readiness score, top blocker count, pending-proposal count, stage-gate status.
- **Interaction:** Click any item to filter the center (e.g., click "3 blockers" → agent explains them). Revision/stage switcher lives here.
- **Default visible:** Collapsed to a compact vertical rail; expands on hover/pin. Health chips always shown.

### Center — Agent Workspace
- **Purpose:** Where intent becomes guided work — the conversation and its resulting proposals.
- **Content:** Agent input, streamed reasoning summary, structured answer (Summary / Blockers / Warnings / Suggested changes), and inline **proposal cards** with per-action approve/reject.
- **Interaction:** Type intent or tap a quick prompt; approve/edit/reject proposals; drill into any cited artifact. Conversation is threaded per project.
- **Default visible:** The agent input + latest answer + open proposals. Prior turns are scrollable history.

### Right — Evidence & Actions panel
- **Purpose:** Prove the answer and enable the next move — the home of the trust layer.
- **Content:** AI Source badge (live/fallback/local + model/tokens/latency/requestId), retrieved sources with citations, rule checks, FMEA impact, affected artifacts, stale-knowledge warnings, and quick actions (verify live AI, open Work Queue, generate pack).
- **Interaction:** Expand any evidence item for detail; click a source to preview; click an affected artifact to deep-link into Advanced Engineering.
- **Default visible:** The AI Source badge and source count for the current answer; details expand on demand.

> On small screens the three zones become tabs (Context / Agent / Evidence) with the Agent tab default — but mobile-first redesign is explicitly deferred (see §11).

---

## 6. Agent Home Concept

The new landing page — replaces the Execution Cockpit as the default route. It is a **pulse + prompt**: a glanceable project state above a single, prominent agent input.

**Sections (top to bottom):**
1. **Project header** — project name, current revision (e.g., *Rev 0.1 — architecture sketch*), current stage, and a one-line "what this stage means."
2. **Live AI status** — the AI Source health chip backed by `/ai/verify`: green *Live (gpt-5-nano)* / amber *Fallback* / gray *Local only*, with last-verified time.
3. **Knowledge sync status** — Knowledge Lake freshness: indexed docs, last ingest, and a "stale" warning if artifacts changed since last embedding.
4. **Top blockers** — the 3–5 highest-impact blockers, each with severity and a "Explain" action that hands the blocker to the agent.
5. **Pending proposals** — count + preview of proposal bundles awaiting approval (deep-links to Review & Commit).
6. **Suggested next actions** — 2–4 agent-generated, stage-aware next steps ("Run PCB Constraint Reviewer before PCB prep," "Resolve 2 critical expert-feedback items").
7. **Primary agent input** — the central "Tell Bloomii what you want to achieve…" field. The single most prominent element on the page.
8. **Quick prompts** — one-tap intents: *Are we ready for expert review?* · *Explain the top blockers* · *What should I do next?* · *Generate PCB designer pack* · *Create Rev 0.2 from expert feedback*.
9. **Recent activity** — last agent runs, commits, uploads, and gate changes, each with provenance and a link back to the turn.

**Default state for a fresh/unsynced project:** the page shows a friendly "Sync this project to the cloud to activate the live agent" affordance (idempotent sync), so the first prompt just works.

---

## 7. Agent Conversation Patterns

Each flow follows the §3 loop: **user input → structured agent response → evidence → proposed actions → approval**. Nothing commits without approval.

### 7.1 "Are we ready for expert review?"
- **User input:** *"Are we ready for expert review?"*
- **Response structure:** Verdict (Ready / Not ready) → the specific gate criteria and which pass/fail → summary of remaining work.
- **Evidence shown:** Readiness score, blocker list, traceability gaps, unresolved FMEA-critical items, retrieved review-checklist sources with citations, AI Source badge.
- **Proposed actions:** "Resolve blocker X," "Add missing test for FMEA-07," "Generate Expert Review pack."
- **Approval:** User approves each remediation action; approving "Generate pack" produces an outcome pack (no design mutation).

### 7.2 "Create Rev 0.2 from expert feedback"
- **User input:** *"Create Rev 0.2 from the latest expert feedback."*
- **Response structure:** Proposed change set derived from unresolved feedback, grouped by subsystem, with rationale per change.
- **Evidence shown:** Source feedback items (cited), affected artifacts, FMEA/rule impact of each change, provenance.
- **Proposed actions:** "Open Rev 0.2," + a bundle of scoped edits (component swap, constraint update, new test). Each is individually approvable.
- **Approval:** User approves the revision open + selected changes; commit stamps each with citations and creates the new revision. Rejected items stay in the queue.

### 7.3 "Upload this datasheet and update the design"
- **User input:** uploads a PDF + *"Use this datasheet to update the design."*
- **Response structure:** Extraction summary (Document Intelligence) → detected parameters → where they conflict with or complete the current design.
- **Evidence shown:** Parsed datasheet fields, matched component mapping, retrieval hits, provenance; a **stale-knowledge** note until embedding completes.
- **Proposed actions:** "Add component mapping," "Update electrical budget," "Add pin constraints," "Index into Knowledge Lake."
- **Approval:** User approves indexing + specific design updates; the agent re-grounds on the freshly indexed doc for follow-ups.

### 7.4 "Explain the top blockers"
- **User input:** *"Explain the top blockers."*
- **Response structure:** Ranked blockers, each with plain-language cause, impact, and the safe fix path.
- **Evidence shown:** Per-blocker: design-rule results, FMEA linkage, affected artifacts, sources, provenance.
- **Proposed actions:** For each blocker, a targeted remediation proposal (or "open the relevant module" deep-link).
- **Approval:** Optional — explanation is read-only; remediation proposals require approval to commit.

### 7.5 "Generate PCB designer pack"
- **User input:** *"Generate a pack for the PCB designer."*
- **Response structure:** Readiness check for a design-handoff pack → contents list → any gaps that would make the pack misleading.
- **Evidence shown:** Included artifacts (schematic sketch, BOM, pin map, constraints, test points), staleness of each, provenance of any AI-authored notes.
- **Proposed actions:** "Fill gap X first," then "Generate pack." Pack generation is an **export/outcome** action, never a design mutation.
- **Approval:** User approves generation; the pack is produced with a provenance manifest and a "not manufacturing-ready" disclaimer.

### 7.6 "What should I do next?"
- **User input:** *"What should I do next?"*
- **Response structure:** The single highest-value safe next step given current stage, with 1–2 alternatives.
- **Evidence shown:** Why this step (blockers/gate criteria it unblocks), affected artifacts, provenance.
- **Proposed actions:** The recommended action as an approvable proposal + "show me the queue."
- **Approval:** User approves to proceed; declining surfaces the alternatives.

---

## 8. Trust Layer

The trust layer is **systemic**, not per-panel: any surface that shows AI output renders the same evidence contract (already seeded by `aiProvenance` + the AI Source badge). Every AI answer must show:

| Signal | UI treatment | Source |
|---|---|---|
| **AI provenance** | AI Source badge on every answer (provider, model, deployment, api version) | `aiProvenance` |
| **Live model status** | Green *Live* chip; `/ai/verify` on demand from Agent Home + Admin | `liveModelCall`, `/ai/verify` |
| **Fallback status** | Amber *Fallback* chip with reason; `requireLiveAi` can hard-block silent fallback (502) | `fallbackUsed`, `fallbackReason` |
| **Retrieval sources** | Right-panel source list with count; "(none indexed)" when empty | grounding sources |
| **Citations** | Inline `[n]` markers in the answer, linked to the source list | agent output |
| **Rule checks** | Pass/fail chips tied to Design Rules results | design-rule engine |
| **FMEA impact** | "Affects FMEA-07 (RPN↑)" annotations on proposals | FMEA linkage |
| **Affected artifacts** | Chips that deep-link into Advanced Engineering modules | proposal payload |
| **Stale-knowledge warnings** | Banner when artifacts changed after last embedding / index sync | Knowledge Lake sync state |

**Rules:**
- **No answer without visible grounding.** If retrieval returns nothing, say so — never imply evidence that isn't there.
- **Live vs. not is never ambiguous.** The badge color + label is always present; `requireLiveAi` lets the user demand a genuine live call or a clean 502.
- **Provenance travels with commits.** Approved actions carry their source citations and `auditEventId` into the project record and audit log.

---

## 9. Work Queue Model

A single, prioritized **decision inbox** — the operational heart of the agent-first product. It unifies everything currently scattered across panels into one triage list, so the user never has to remember which module hides an open task.

**Item types:**
1. **Pending proposals** — agent proposal bundles awaiting approve/reject.
2. **Unprocessed uploads** — datasheets / feedback docs uploaded but not yet parsed or indexed.
3. **Stale knowledge sync** — artifacts changed since last embedding; retrieval may be outdated.
4. **Failed smoke tests** — bring-up / test-intelligence checks that regressed.
5. **Unresolved expert feedback** — critical/major items not yet triaged, implemented, or dismissed.
6. **Blocked stage gates** — gate criteria failing (readiness, compliance, traceability).
7. **Stale export packs** — previously generated packs now out of date vs. the current revision.

**Item shape (uniform):** title · type · severity/priority · affected artifact(s) · provenance (if AI-derived) · age · primary action ("Ask agent" / "Review" / "Process" / "Re-run" / "Regenerate").

**Behaviors:**
- **Agent-sortable.** "Bloomii, what's most important?" reorders the queue by impact.
- **One-click handoff.** Any item can be handed to the agent for explanation or a remediation proposal.
- **Cleared by commits.** Completing the §3 loop resolves the corresponding queue item and logs it to Recent Activity.
- **Badge on Agent Home + nav** shows the actionable count.

---

## 10. How Epics 42–49 Should Be Revised

Re-sequenced as an **agent-first delivery order**. (Original epic text isn't in-repo — these are proposed revisions labeled R1–R8; map to 42–49 in the authoritative backlog.)

### R1 — Agent Home & Three-Zone Shell
- **Purpose:** Make the agent the front door; establish the context / workspace / evidence layout.
- **Key UI surfaces:** Agent Home landing, three-zone shell, project-context rail, agent input + quick prompts.
- **Key backend logic:** Reuse orchestrator + `/ai/verify`; add a lightweight "project pulse" aggregate (readiness, blockers, proposals, sync status).
- **Dependencies:** Existing orchestrator, provenance layer, project sync.
- **Success:** New users land on Agent Home, type a goal, and get a grounded answer without touching the sidebar.

### R2 — Information Architecture Regrouping
- **Purpose:** Collapse the flat ~40-item sidebar into the 8 groups (§4); move deep modules under Advanced Engineering.
- **Key UI surfaces:** New grouped navigation, Advanced Engineering index, deep-link plumbing from evidence → modules.
- **Key backend logic:** None (routing/labels only).
- **Dependencies:** R1.
- **Success:** Every existing module is reachable in ≤2 clicks; top level shows 8 groups, not 40 items.

### R3 — Proposal Bundles & Review/Commit
- **Purpose:** First-class proposal bundles with per-action approve/edit/reject and audited commit.
- **Key UI surfaces:** Proposal cards in center zone, Review & Commit surface, commit confirmation with provenance.
- **Key backend logic:** Bundle model on agent runs; approve/reject/commit endpoints with audit + citation stamping (extends current proposed-action flow).
- **Dependencies:** R1.
- **Success:** A user turns an agent answer into committed, cited changes — with zero silent mutation.

### R4 — Systemic Trust Layer
- **Purpose:** Make provenance/evidence render uniformly on every AI surface (§8).
- **Key UI surfaces:** Evidence panel, AI Source badge everywhere, live-verify control, stale-knowledge banners.
- **Key backend logic:** Ensure all AI paths return `aiProvenance`; expose sync-freshness signal.
- **Dependencies:** R1, R3.
- **Success:** No AI answer appears anywhere without a live/fallback/local badge and its sources.

### R5 — Unified Work Queue
- **Purpose:** One decision inbox aggregating the seven item types (§9).
- **Key UI surfaces:** Work Queue list, item cards, agent handoff, nav/home badges.
- **Key backend logic:** Aggregator that unions proposals, uploads, sync state, smoke tests, feedback, gates, export staleness.
- **Dependencies:** R3, R4.
- **Success:** Users triage all outstanding decisions from one place; queue clears as loops complete.

### R6 — Uploads → Design (evidence-in loop)
- **Purpose:** Datasheet/feedback upload → parse (Document Intelligence) → index (Knowledge Lake) → agent-proposed design updates.
- **Key UI surfaces:** Uploads group, extraction summary, "update the design" proposals, indexing status.
- **Key backend logic:** Wire ingest → embedding → retrieval; expose stale-knowledge state.
- **Dependencies:** R3, R4.
- **Success:** Flow 7.3 works end-to-end with visible provenance and re-grounding.

### R7 — Stage Gates & Outcome Packs
- **Purpose:** Agent-guided stage progression (Revisions → Expert Review → Pilot → Compliance) and outcome-pack generation.
- **Key UI surfaces:** Stage Gates group, gate criteria views, Exports group, pack manifests with disclaimers.
- **Key backend logic:** Gate evaluation service; pack generation with provenance manifest; export staleness detection.
- **Dependencies:** R3, R5.
- **Success:** Flows 7.1, 7.2, 7.5 work; packs carry provenance + "not manufacturing-ready" disclaimer.

### R8 — Copilot Sunset & Single-Assistant Consolidation
- **Purpose:** Retire the local rule-based Copilot; make the live Hardware AI agent the one assistant.
- **Key UI surfaces:** Remove Copilot nav item; migrate any unique local prompts into quick prompts; redirect deep links.
- **Key backend logic:** None (frontend removal); keep offline deterministic *fallback* inside the agent, clearly badged.
- **Dependencies:** R1, R4 (so users don't lose an offline path without a labeled fallback).
- **Success:** One assistant, one trust story; no "which AI is real?" ambiguity.

---

## 11. What Not To Build Yet

Defer explicitly to protect focus:
- **Full visual redesign / rebrand** — reuse the current design system; this is an IA + interaction-model change, not a skin.
- **Marketplace / community** — no sharing, templates marketplace, or public content.
- **Mobile-first redesign** — responsive tabs are enough; no dedicated mobile app or mobile-optimized flows.
- **Automation / control UX** — no closed-loop device control or "auto-apply" agent actions. Approval stays mandatory.
- **Broad non-hardware assistant features** — stay strictly within the hardware scope (no general chat, docs assistant, or unrelated domains).
- **Production-grade auth polish** — keep current auth unless it *blocks* the agent-first flows; defer SSO/roles/tenant UX refinement.
- **Multi-project portfolio views, analytics dashboards, cost dashboards** — single active project is the unit of work for now.

---

## 12. Implementation Principles

1. **Agent guides, user approves.** The agent proposes; the human commits. Always.
2. **No silent mutation.** No code path changes project state without an explicit approved action + audit entry.
3. **Provenance always visible.** Every AI answer shows live/fallback/local status, model, sources, and citations — no exceptions.
4. **Retrieval before answers.** Ground on project state + Knowledge Lake first; label anything unsupported as `ASSUMPTION:`; say "(none indexed)" honestly.
5. **Advanced modules remain accessible.** Depth is reorganized, never removed; the agent's evidence deep-links straight into it.
6. **Simple path first, deep detail second.** Default to the guided conversation; reveal engineering surfaces on demand.
7. **Speed without pretending hardware is easy.** Move fast on the *workflow*, stay honest about hardware risk — keep the "architecture sketch — not manufacturing-ready" candor and expert-review gates intact.
8. **One assistant, one trust story.** Consolidate on the live agent; the offline path exists only as a clearly badged fallback.

---

*End of brief. No code has been written. This document is intended to drive the revision of Epics 42–49 before any implementation begins.*
