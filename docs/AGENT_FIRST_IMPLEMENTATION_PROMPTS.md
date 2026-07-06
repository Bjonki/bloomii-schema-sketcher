# Bloomii Agent-First — Implementation Master Prompts (R1–R11)

**Status:** Implementation-ready planning. No code in this document.
**Date:** 2026-07-06
**Source of truth:** [AGENT_FIRST_UX_REDESIGN_BRIEF.md](AGENT_FIRST_UX_REDESIGN_BRIEF.md)
**Scope:** Hardware-only. Frontend + backend live on Azure (Azure OpenAI `gpt-5-nano`, AI Search, PostgreSQL, Blob, Document Intelligence, Key Vault, App Insights, MCP gateway). AI provenance/trust layer already shipped (`/ai/verify`, `aiProvenance`, `requireLiveAi`, `AiSourceBadge`).

## How to use this document
Each section **R1–R11** is a self-contained master prompt you can hand to an implementing agent. Ship them **in order**, one PR per epic, each independently deployable and smoke-tested. Do **not** attempt a single large rewrite.

### Global invariants (apply to every epic)
1. **Agent proposes → user approves → system commits. No silent mutation.** No code path may change project/revision state without an explicit, approved action plus an audit entry.
2. **Provenance always visible.** Every AI answer renders the `AiSourceBadge` (live / fallback / local) with sources; no AI output without visible grounding.
3. **Preserve all engineering modules.** Reorganize and deep-link; never delete a module or its route.
4. **Do not remove the local Copilot.** Demote it and label it clearly as local/fallback/diagnostic (finalized in R11).
5. **Hardware-only.** No general-purpose assistant scope, no non-hardware features.
6. **Local-first still works.** Cloud-off must degrade gracefully to labeled local/deterministic output.
7. **Additive over destructive.** Prefer new surfaces + feature flags; keep existing routes reachable until an epic explicitly supersedes them.

### Shared reference map (real paths)
- **Nav / shell:** [src/App.tsx](../src/App.tsx), [src/components/layout/Sidebar.tsx](../src/components/layout/Sidebar.tsx), [src/components/layout/TopBar.tsx](../src/components/layout/TopBar.tsx)
- **Store:** [src/store/useProjectStore.ts](../src/store/useProjectStore.ts)
- **Cockpit (reuse for pulse):** [src/components/cockpit/ExecutionCockpitPage.tsx](../src/components/cockpit/ExecutionCockpitPage.tsx)
- **Live agent:** [src/components/agents/AgentRunsPage.tsx](../src/components/agents/AgentRunsPage.tsx), [src/components/agents/AgentResultView.tsx](../src/components/agents/AgentResultView.tsx), [src/lib/agents/agentClient.ts](../src/lib/agents/agentClient.ts), [src/lib/agents/agentTypes.ts](../src/lib/agents/agentTypes.ts)
- **Provenance:** [src/components/common/AiSourceBadge.tsx](../src/components/common/AiSourceBadge.tsx)
- **Cloud client/types:** [src/lib/cloud/cloudClient.ts](../src/lib/cloud/cloudClient.ts), [src/lib/cloud/cloudTypes.ts](../src/lib/cloud/cloudTypes.ts), [src/components/cloud/CloudSettingsPage.tsx](../src/components/cloud/CloudSettingsPage.tsx)
- **Local Copilot (demote, don't delete):** src/components/copilot2/*, src/lib/copilot2/*
- **Backend routes:** [backend/app/routes/ai.py](../backend/app/routes/ai.py), [backend/app/routes/agents.py](../backend/app/routes/agents.py), [backend/app/routes/projects.py](../backend/app/routes/projects.py), [backend/app/routes/knowledge.py](../backend/app/routes/knowledge.py), [backend/app/routes/datasheets.py](../backend/app/routes/datasheets.py), [backend/app/routes/feedback_docs.py](../backend/app/routes/feedback_docs.py), [backend/app/routes/audit.py](../backend/app/routes/audit.py)
- **Backend agents/services/models:** backend/app/agents/*, backend/app/services/*, backend/app/models/*
- **Deploy:** [scripts/deploy-app-dev.ps1](../scripts/deploy-app-dev.ps1), [scripts/deploy-frontend-dev.ps1](../scripts/deploy-frontend-dev.ps1)
- **Smoke docs:** [docs/LIVE_SMOKE_TEST_DEV.md](LIVE_SMOKE_TEST_DEV.md), [docs/DEPLOYMENT_STATUS_DEV.md](DEPLOYMENT_STATUS_DEV.md)

---

## R1 — Agent Home MVP

**Purpose:** Introduce a new default landing surface that makes the live Hardware AI Agent the front door: a glanceable project pulse above one prominent agent input. Ship as an *additional* route (feature-flagged as default) without disturbing existing panels.

**Files/components likely to create or modify:**
- Create: `src/components/agentHome/AgentHomePage.tsx`, `AgentHomeHeader.tsx`, `AgentPulseCards.tsx`, `AgentPrimaryInput.tsx`, `QuickPrompts.tsx`, `RecentActivityList.tsx`.
- Create: `src/lib/agentHome/pulse.ts` (client-side pulse assembly from store + cloud status).
- Modify: [src/App.tsx](../src/App.tsx) (add `agentHome` section + make it the default route behind a flag), [src/store/useProjectStore.ts](../src/store/useProjectStore.ts) (default `section`, quick-prompt intent handoff).
- Reuse: [ExecutionCockpitPage.tsx](../src/components/cockpit/ExecutionCockpitPage.tsx) selectors for readiness/blockers; [AiSourceBadge.tsx](../src/components/common/AiSourceBadge.tsx); [AgentRunsPage.tsx](../src/components/agents/AgentRunsPage.tsx) run logic (extract a reusable `useAgentRun` hook).

**Frontend behavior:**
- New default landing shows: project/revision/stage header, live AI status chip (from `/ai/verify` and/or cloud status), knowledge-sync freshness, top 3–5 blockers, pending-proposal count (placeholder until R5), 2–4 suggested next actions, the primary agent input, quick prompts, and recent activity.
- Quick prompts and "Explain" on a blocker pre-fill the agent input and run the live agent (reusing the R-fixed `ensureCloudProject` + cloud-id flow).
- Cloud-off or unsynced project: show a friendly "Sync to activate the live agent" affordance (idempotent sync); local/deterministic answers remain labeled.

**Backend behavior:**
- No new mutations. Optionally add a read-only `GET /projects/{id}/pulse` aggregate (readiness score, blocker count, proposal count placeholder, last-sync, knowledge freshness) — but MVP may assemble pulse client-side to avoid backend work. Reuse `/ai/verify` and `/cloud/status`.

**Data models:**
- Frontend `ProjectPulse` type (revision, stage, aiStatus, knowledgeFreshness, blockers[], pendingProposals, suggestedActions[]). No breaking backend model changes; if `GET /pulse` is added, mirror as a Pydantic `ProjectPulse` model.

**Integration points:** `/ai/verify`, `/cloud/status`, existing agent run endpoint, project sync (cloud id), store selectors for blockers/readiness.

**Tests:**
- Unit: `pulse.ts` assembly (blocker ranking, freshness calc, cloud-off fallback).
- Component: AgentHomePage renders pulse; quick prompt triggers a run; unsynced state shows sync affordance.
- Keep the existing 386 frontend tests green.

**Deployment/smoke-test expectations:**
- Frontend redeploy via [deploy-frontend-dev.ps1](../scripts/deploy-frontend-dev.ps1). Smoke: landing loads (HTTP 200), AI status chip resolves live, a quick prompt returns a grounded answer with an `AiSourceBadge`.
- Update [LIVE_SMOKE_TEST_DEV.md](LIVE_SMOKE_TEST_DEV.md) with an Agent Home row.

**Success criteria:** A new user lands on Agent Home, taps a quick prompt, and receives a grounded, provenance-badged answer without opening the sidebar. No regression to existing panels.

**Non-goals:** Three-zone layout (R2), grouped nav (R3), real proposal commit (R5), work queue population (R6). Pending-proposal count may be a placeholder.

---

## R2 — Three-Zone Agent Workspace Shell

**Purpose:** Establish the durable app frame — left project-context rail, center agent workspace, right evidence/actions panel — that every subsequent epic renders into. Wrap Agent Home in the shell; keep legacy panels reachable inside the center zone.

**Files/components likely to create or modify:**
- Create: `src/components/shell/AgentWorkspaceShell.tsx`, `ProjectContextRail.tsx`, `AgentWorkspaceCenter.tsx`, `EvidencePanel.tsx` (stub in R2, filled in R4).
- Create: `src/lib/shell/layoutStore.ts` or extend [useProjectStore.ts](../src/store/useProjectStore.ts) with layout state (rail collapsed, evidence open, active zone on mobile).
- Modify: [src/App.tsx](../src/App.tsx) (render the shell; route panels into the center), [Sidebar.tsx](../src/components/layout/Sidebar.tsx) (coexist or fold into the context rail behind a flag).

**Frontend behavior:**
- Three responsive zones; center hosts Agent Home by default and can host any existing panel (deep-linked). Left rail shows project/revision/stage, health chips, revision/stage switcher. Right panel is an empty, dismissible evidence stub in R2.
- Persisted layout prefs (collapsed rail, evidence open) via store persistence.
- Responsive: on narrow widths, zones become tabs (Context / Agent / Evidence) with Agent default. (No mobile-first polish — deferred.)

**Backend behavior:** None.

**Data models:** Frontend `LayoutState` (railCollapsed, evidenceOpen, activeZone). No backend changes.

**Integration points:** Store persistence; existing routing; Agent Home (R1) mounts in center.

**Tests:**
- Component: shell renders three zones; collapsing rail persists; center swaps panels; responsive tab fallback.
- Snapshot/interaction test that legacy panels still mount inside the center.

**Deployment/smoke-test expectations:** Frontend redeploy. Smoke: shell renders on desktop + narrow viewport; existing modules open in the center; no console errors.

**Success criteria:** A stable three-zone frame exists; Agent Home and all legacy modules render inside it; layout prefs persist. No feature removed.

**Non-goals:** Populating the evidence panel (R4), grouped nav (R3), mobile-optimized UX.

---

## R3 — Grouped Navigation + Advanced Engineering

**Purpose:** Collapse the flat ~40-item sidebar into the 8 outcome groups from the brief; move deep modules under **Advanced Engineering** while keeping every route reachable in ≤2 clicks and deep-linkable from evidence.

**Files/components likely to create or modify:**
- Create: `src/components/nav/GroupedNav.tsx`, `src/components/advanced/AdvancedEngineeringIndex.tsx`, `src/lib/nav/navModel.ts` (group → sections mapping).
- Modify: [Sidebar.tsx](../src/components/layout/Sidebar.tsx), [src/App.tsx](../src/App.tsx) (section registry unchanged; grouping is a presentation layer), [ProjectContextRail.tsx] (surface group entry points).

**Frontend behavior:**
- Top-level shows 8 groups: Agent Home, Work Queue, Review & Commit, Uploads, Stage Gates, Exports, Advanced Engineering, Cloud/Knowledge/Admin.
- Advanced Engineering is an index page listing the ~25 deep modules (Architecture, BOM, Pin Map, FMEA, Electrical Budget, PCB Constraints, Traceability, etc.), each opening its existing panel unchanged.
- Deep-link contract: a stable `section` id per module so evidence/citations/affected-artifact chips can navigate directly.
- Legacy flat sidebar available behind a "classic nav" toggle during transition.

**Backend behavior:** None.

**Data models:** Frontend `NavGroup` / `NavItem` model. No backend change.

**Integration points:** Existing `Section` union in App; store `setSection`; deep-link targets used by R4/R5.

**Tests:**
- Unit: navModel maps every existing section into exactly one group (guard test: no orphan sections).
- Component: grouped nav opens each module; Advanced Engineering index lists all deep modules; classic toggle works.

**Deployment/smoke-test expectations:** Frontend redeploy. Smoke: every module reachable ≤2 clicks; deep-link to e.g. FMEA works.

**Success criteria:** Top level shows 8 groups, not 40 items; all modules preserved and reachable; a guard test proves no section is orphaned.

**Non-goals:** Removing modules; changing module internals; building Work Queue/Uploads/Stage Gates content (later epics own their pages — R3 only wires the group shells).

---

## R4 — Systemic Evidence / AI Source Panel

**Purpose:** Fill the right-zone evidence panel so every AI answer, anywhere, renders a uniform trust contract: provenance, live/fallback/local status, sources, citations, rule checks, FMEA impact, affected artifacts, stale-knowledge warnings.

**Files/components likely to create or modify:**
- Create: `src/components/shell/EvidencePanel.tsx` (real), `EvidenceProvenance.tsx`, `EvidenceSources.tsx`, `EvidenceRuleChecks.tsx`, `EvidenceFmeaImpact.tsx`, `EvidenceAffectedArtifacts.tsx`, `StaleKnowledgeBanner.tsx`.
- Create: `src/lib/evidence/evidenceModel.ts` (normalize an agent run/answer into an `EvidenceView`).
- Modify: [AgentResultView.tsx](../src/components/agents/AgentResultView.tsx) and Agent Home answer rendering to push evidence into the panel; extend [AiSourceBadge.tsx](../src/components/common/AiSourceBadge.tsx) usage.
- Backend (optional): ensure `aiProvenance` + sources + rule/FMEA linkage are present on all AI responses.

**Frontend behavior:**
- When an agent answer is active, the right panel shows: `AiSourceBadge` (provider/model/deployment/tokens/latency/requestId), retrieved sources with `[n]` citations linked from the answer, rule pass/fail chips, FMEA impact annotations, affected-artifact chips (deep-link via R3), and a stale-knowledge banner when applicable.
- "Verify live AI" control (calls `/ai/verify`) and `requireLiveAi` indicator surfaced here.
- Empty retrieval renders an honest "(none indexed)" state.

**Backend behavior:**
- Guarantee every AI-producing endpoint returns `aiProvenance` and structured sources. Add a knowledge-freshness signal (e.g., `knowledgeStale: bool` on pulse/agent responses) derived from last ingest vs. last artifact change.

**Data models:**
- Frontend `EvidenceView` (provenance, sources[], citations[], ruleChecks[], fmeaImpact[], affectedArtifacts[], knowledgeStale).
- Backend: extend agent/RAG responses (already carry `aiProvenance`) with `knowledgeStale`; keep additive/optional.

**Integration points:** `aiProvenance` (shipped), grounding sources, Design Rules results, FMEA linkage, Knowledge Lake sync state, R3 deep links.

**Tests:**
- Unit: `evidenceModel` normalization (live vs fallback vs local; empty sources; stale flag).
- Component: panel renders all evidence sections; citations link to sources; affected artifact deep-links.
- Backend: response-shape tests asserting `aiProvenance` + sources present on agent + RAG paths (extend `backend/tests/test_ai_provenance.py`).

**Deployment/smoke-test expectations:** Backend + frontend redeploy. Smoke: run an agent → evidence panel shows live badge, ≥0 sources honestly, verify-live works. Update smoke doc.

**Success criteria:** No AI answer appears anywhere without a live/fallback/local badge and its sources; evidence is uniform across Agent Home and legacy agent view.

**Non-goals:** Proposal commit UI (R5); founder-mode explanations (R9).

---

## R5 — Proposal Review + Commit

**Purpose:** Make proposal bundles first-class: the agent emits typed, cited proposed actions; the user approves/edits/rejects; approved actions commit to project/revision state with audit + provenance. Enforce the no-silent-mutation invariant end-to-end.

**Files/components likely to create or modify:**
- Create: `src/components/review/ReviewCommitPage.tsx`, `ProposalBundleCard.tsx`, `ProposedActionRow.tsx`, `CommitConfirmDialog.tsx`.
- Create/extend: `src/lib/agents/proposals.ts` (bundle typing, apply-approved-action mapping — reuse the existing `applyAction` logic in [AgentRunsPage.tsx](../src/components/agents/AgentRunsPage.tsx)).
- Modify: [agentClient.ts](../src/lib/agents/agentClient.ts) (approve/reject already exist; add bundle-level approve), store mutators for committing approved actions.
- Backend: [agents.py](../backend/app/routes/agents.py) (bundle approve/commit endpoints extend existing approve/reject), audit via [audit.py](../backend/app/routes/audit.py).

**Frontend behavior:**
- Agent answers render inline proposal cards (in center) and a consolidated **Review & Commit** page. Per-action approve/edit/reject; optional bundle approve.
- Commit converts approved actions into local project records (existing `applyAction` types) and cloud-synced state, each stamped with source citations + `auditEventId`. Rejections logged and returned to the queue (R6).
- Explicit commit confirmation; nothing applies on view.

**Backend behavior:**
- Persist proposal bundles on agent runs; approve/reject/commit endpoints record audit events and stamp provenance. Ensure commit is idempotent and never triggered implicitly by a GET.

**Data models:**
- Backend: `ProposalBundle` (id, runId, actions[], status) and `ProposedAction` (already exists) with `status`, `citations`, `auditEventId`.
- Frontend mirror types in [agentTypes.ts](../src/lib/agents/agentTypes.ts).

**Integration points:** Existing proposed-action pipeline, audit service, project store mutators, evidence panel (R4) shows per-proposal impact, Work Queue (R6) consumes pending/rejected.

**Tests:**
- Backend: approve→commit writes audit + returns updated run; reject logs; no mutation without approval (negative test).
- Frontend: proposal card approve/reject; commit dialog; applied action creates the expected local record.

**Deployment/smoke-test expectations:** Backend + frontend redeploy. Smoke: run agent → approve one action → commit → verify audit event + committed record; reject another → appears unresolved. Update smoke doc.

**Success criteria:** A user turns an agent answer into committed, cited changes with an audit trail; there is no path to mutate state without an approved action.

**Non-goals:** Unified queue aggregation (R6); uploads-driven proposals (R7).

---

## R6 — Work Queue

**Purpose:** A single prioritized decision inbox unifying the seven item types: pending proposals, unprocessed uploads, stale knowledge sync, failed smoke/bring-up tests, unresolved expert feedback, blocked stage gates, stale export packs.

**Files/components likely to create or modify:**
- Create: `src/components/queue/WorkQueuePage.tsx`, `QueueItemCard.tsx`, `QueueFilters.tsx`, `src/lib/queue/queueModel.ts` (aggregate + rank).
- Backend: `backend/app/routes/queue.py` (`GET /projects/{id}/queue`) and `backend/app/services/queue_service.py` (union across sources).
- Modify: Agent Home + nav to show actionable count badge.

**Frontend behavior:**
- One list with uniform item shape (title, type, severity, affected artifacts, provenance if AI-derived, age, primary action). Filter by type; "Ask agent" handoff on any item; agent-sortable ("what's most important?").
- Completing a loop (R5 commit, R7 processing, gate pass) clears the item and logs to Recent Activity.

**Backend behavior:**
- `GET /queue` aggregates: pending proposals (R5), uploads not yet parsed/indexed (R7 sources), knowledge staleness (R4 signal), failed tests, unresolved expert feedback, failing gates (R8), stale export packs (R8). Read-only; each item references its owning resource + action.

**Data models:**
- Backend `QueueItem` (id, type, title, severity, refId, refType, provenance?, age, primaryAction) + `Queue` wrapper. Frontend mirror.

**Integration points:** R4 (staleness), R5 (proposals), R7 (uploads), R8 (gates/exports), expert feedback + test-intelligence services.

**Tests:**
- Backend: aggregator unions each source; ranking; empty-state.
- Frontend: queue renders mixed items; filter; agent handoff; count badge.

**Deployment/smoke-test expectations:** Backend + frontend redeploy. Smoke: create a pending proposal + an unprocessed upload → both appear in the queue with correct types. Update smoke doc.

**Success criteria:** All outstanding decisions are triageable from one place; items clear as loops complete; Agent Home badge reflects the count.

**Non-goals:** Automated resolution (approval still required); cross-project queues.

---

## R7 — Uploads → Design Workflow

**Purpose:** Close the evidence-in loop: upload a datasheet/feedback doc → parse (Document Intelligence) → index (Knowledge Lake / AI Search) → agent proposes cited design updates → user approves → commit. Re-ground on the freshly indexed doc.

**Files/components likely to create or modify:**
- Create: `src/components/uploads/UploadsPage.tsx`, `UploadDropzone.tsx`, `ExtractionSummary.tsx`, `IndexingStatus.tsx`.
- Reuse/extend: [datasheets.py](../backend/app/routes/datasheets.py), [feedback_docs.py](../backend/app/routes/feedback_docs.py), [knowledge.py](../backend/app/routes/knowledge.py); existing Datasheet Intelligence + Expert Feedback Import panels (fold into Uploads group, keep routes).
- Frontend lib: `src/lib/uploads/uploadFlow.ts`.

**Frontend behavior:**
- Upload → show extraction summary (parsed parameters) → "update the design" produces proposal bundle (R5) with citations to the parsed doc → approve → commit. Indexing status + stale-knowledge banner until embedding completes; agent re-grounds after index.

**Backend behavior:**
- Ensure ingest → Document Intelligence parse → embedding → AI Search index pipeline is wired and observable; expose per-upload status; mark knowledge fresh on completion. Proposals derived from extracted params are proposal-only (no auto-apply).

**Data models:**
- `Upload` (id, kind, status: uploaded|parsed|indexed|failed, extracted{}, sourceRef) + `IndexingStatus`. Frontend mirror. Proposals reference `sourceRef` for citations.

**Integration points:** Document Intelligence, Blob, AI Search/Knowledge Lake, R4 staleness signal, R5 proposals, R6 queue (unprocessed uploads).

**Tests:**
- Backend: parse→index status transitions; failure path; proposals cite the doc.
- Frontend: dropzone → extraction summary → proposal → approve → commit; indexing banner.

**Deployment/smoke-test expectations:** Backend + frontend redeploy. Smoke: upload a sample datasheet PDF → parsed fields shown → indexed → agent proposes a cited update → approve/commit. Update smoke doc.

**Success criteria:** Brief flow 7.3 works end-to-end with visible provenance and post-index re-grounding; unprocessed uploads surface in the queue.

**Non-goals:** OCR quality tuning; bulk ingestion; non-hardware document types.

---

## R8 — Stage Gates + Outcome Export Packs

**Purpose:** Agent-guided stage progression (Revisions → Expert Review → Pilot → Compliance) with explicit gate criteria, plus outcome-pack generation (PCB designer / manufacturing / expert-review packs) carrying a provenance manifest and honest disclaimers.

**Files/components likely to create or modify:**
- Create: `src/components/gates/StageGatesPage.tsx`, `GateCriteriaView.tsx`, `src/components/exports/OutcomePacksPage.tsx`, `PackManifestView.tsx`.
- Backend: `backend/app/routes/gates.py` + `backend/app/services/gate_service.py`; extend export/EDA services for pack generation + staleness.
- Reuse: Revisions, Expert Review, Pilot Pack, Compliance, Traceability panels + [export/EDA] surfaces (fold into Stage Gates / Exports groups, keep routes).

**Frontend behavior:**
- Stage Gates page shows each gate's pass/fail criteria with agent explanations and remediation proposals (R5). "Generate pack" is an export action (never a design mutation); packs list contents, per-item staleness, and provenance of AI-authored notes; carry "architecture sketch — not manufacturing-ready" disclaimer.

**Backend behavior:**
- Gate evaluation service computes criteria from readiness/traceability/FMEA/compliance. Pack generation assembles artifacts + provenance manifest; export staleness detection vs. current revision. All read-only except explicit, approved commits.

**Data models:**
- `StageGate` (id, stage, criteria[], status), `GateCriterion` (id, label, pass, evidenceRef), `OutcomePack` (id, kind, contents[], manifest{provenance}, staleAt). Frontend mirrors.

**Integration points:** Readiness/traceability/FMEA/compliance services, R5 proposals, R6 queue (blocked gates, stale packs), R4 evidence/provenance.

**Tests:**
- Backend: gate evaluation pass/fail; pack manifest includes provenance + disclaimer; staleness detection.
- Frontend: gate criteria view; generate pack; stale-pack indicator.

**Deployment/smoke-test expectations:** Backend + frontend redeploy. Smoke: "Are we ready for expert review?" → gate verdict with criteria; generate an expert-review pack with manifest + disclaimer. Update smoke doc.

**Success criteria:** Brief flows 7.1, 7.2, 7.5 work; packs carry provenance manifests and disclaimers; gate/pack issues appear in the queue.

**Non-goals:** Real manufacturing file generation/certification; automated gate advancement without approval.

---

## R9 — Founder / Engineer Explanation Mode

**Purpose:** A dual-depth explanation toggle so the same grounded answer can be read at **founder** level (plain-language, decision-focused) or **engineer** level (technical detail, parameters, citations), without changing the underlying evidence or provenance.

**Files/components likely to create or modify:**
- Create: `src/components/explain/ExplanationModeToggle.tsx`, `src/lib/explain/explanationMode.ts`.
- Modify: agent answer rendering (Agent Home + [AgentResultView.tsx](../src/components/agents/AgentResultView.tsx)); prompt assembly hook.
- Backend: [ai.py](../backend/app/routes/ai.py) / agents orchestrator prompt to accept an `explanationLevel` and shape the narrative (same grounding, different framing).

**Frontend behavior:**
- A persistent toggle (Founder / Engineer). Founder view leads with the decision, risk, and next safe step; Engineer view adds parameters, rule/FMEA detail, and expanded citations. Evidence panel (R4) is identical in both; only the narrative framing changes. Provenance always visible.

**Backend behavior:**
- Accept `explanationLevel: "founder" | "engineer"` on AI requests; adjust system/user prompt to change verbosity/framing only. Grounding, retrieval, and provenance are unchanged. `requireLiveAi` still honored.

**Data models:**
- Add optional `explanationLevel` to AI request models (frontend + backend), default "founder". No change to `aiProvenance`.

**Integration points:** Agent run + RAG endpoints, evidence panel, store preference persistence.

**Tests:**
- Backend: request with each level returns provenance-identical, framing-different output; default applied.
- Frontend: toggle persists; both modes render; evidence unchanged across modes.

**Deployment/smoke-test expectations:** Backend + frontend redeploy. Smoke: same prompt in both modes → same sources/badge, different narrative depth. Update smoke doc.

**Success criteria:** One answer, two readable depths; evidence/provenance identical; preference persists.

**Non-goals:** Multiple personas beyond the two levels; tone/branding rewrites; non-hardware explanations.

---

## R10 — Final Agent-First Studio Integration

**Purpose:** Make Agent Home + three-zone shell the definitive default experience; ensure the full loop (Intent → reasoning → evidence → proposal → approval → commit → stage progress) is coherent across R1–R9; remove transitional flags and classic-nav toggle once parity is proven.

**Files/components likely to create or modify:**
- Modify: [src/App.tsx](../src/App.tsx) (Agent Home default, shell always on), remove transitional feature flags; [Sidebar.tsx](../src/components/layout/Sidebar.tsx) → grouped nav becomes primary; consolidate entry points; polish cross-links between Home ↔ Queue ↔ Review ↔ Gates ↔ Exports.
- Add: end-to-end flow wiring, empty/loading/error states, keyboard/focus polish.

**Frontend behavior:**
- Cohesive studio: every surface reachable from Agent Home; evidence and queue counts consistent; deep links resolve; the core loop is walkable start-to-finish for each brief flow. Classic nav retired (modules still under Advanced Engineering).

**Backend behavior:**
- Consolidate any overlapping endpoints; ensure pulse/queue/gates aggregates are consistent; confirm all AI paths return provenance + staleness.

**Data models:** No new models; reconcile/settle types introduced in R1–R9.

**Integration points:** All prior epics.

**Tests:**
- E2E-style flow tests for each brief conversation pattern (7.1–7.6) at the component/integration level.
- Guard tests: no orphan section; every AI surface badged; no mutation without approval.

**Deployment/smoke-test expectations:** Full backend + frontend redeploy. Run the complete [LIVE_SMOKE_TEST_DEV.md](LIVE_SMOKE_TEST_DEV.md) suite plus new agent-first rows; update [DEPLOYMENT_STATUS_DEV.md](DEPLOYMENT_STATUS_DEV.md).

**Success criteria:** Agent Home is the default; all six brief flows are walkable end-to-end with provenance and approval-gated commits; transitional flags removed with zero feature loss.

**Non-goals:** Visual rebrand; marketplace; mobile-first; automation UX (all deferred per brief §11).

---

## R11 — Legacy Copilot Demotion + Fallback Clarity

**Purpose:** Consolidate the main user-facing assistant around the live Hardware AI Agent while **preserving** the local/deterministic Copilot as a clearly labeled local/fallback/diagnostic path. Guarantee every local/fallback answer is visibly labeled. (No deletion.)

**Files/components likely to create or modify:**
- Modify: [src/App.tsx](../src/App.tsx) / grouped nav — move Copilot out of the primary path into **Cloud/Knowledge/Admin → Diagnostics** (or an "Advanced/Local tools" area); relabel to "Local Copilot (offline/diagnostic)".
- Modify: src/components/copilot2/* — enforce a persistent local/fallback label on every answer; reuse `AiSourceBadge` with `localRuleBasedProvenance()`.
- Ensure the live agent's **offline deterministic fallback** is always badged amber/gray via existing `aiProvenance` (`fallbackUsed`, provider `local_rule_based`).

**Frontend behavior:**
- Copilot remains fully functional but demoted and clearly marked "Local / offline — not the live AI." Primary assistant everywhere is the live agent. Any fallback answer (agent or Copilot) shows an unmistakable label. A short "why am I seeing local output?" explainer links to `/ai/verify`.

**Backend behavior:**
- None required (Copilot is frontend-only). Confirm all backend AI paths honestly report `fallbackUsed` + reason so the UI can label them (already shipped).

**Data models:** No new models; rely on `aiProvenance` (`provider`, `liveModelCall`, `fallbackUsed`, `fallbackReason`).

**Integration points:** `AiSourceBadge`, `localRuleBasedProvenance()`, `/ai/verify`, grouped nav (R3), evidence panel (R4).

**Tests:**
- Component: every Copilot answer renders a local/fallback label; nav places Copilot under diagnostics; live agent remains primary.
- Guard: no unlabeled local/fallback answer can render (assert badge presence).

**Deployment/smoke-test expectations:** Frontend redeploy. Smoke: Copilot answers are labeled local; forcing fallback on the agent (e.g., cloud-off) shows an amber/gray badge; live path stays green. Update smoke doc.

**Success criteria:** One primary assistant (the live agent); the local Copilot is preserved, demoted, and unmistakably labeled; no local/fallback output can appear without a visible label. No "which AI is real?" ambiguity.

**Non-goals:** Deleting Copilot or its code; removing the offline path; changing deterministic Copilot logic beyond labeling/placement.

---

## Sequencing & dependency summary

```mermaid
flowchart TD
    R1[R1 Agent Home MVP] --> R2[R2 Three-Zone Shell]
    R2 --> R3[R3 Grouped Nav + Advanced Eng]
    R2 --> R4[R4 Evidence / AI Source Panel]
    R3 --> R5[R5 Proposal Review + Commit]
    R4 --> R5
    R5 --> R6[R6 Work Queue]
    R5 --> R7[R7 Uploads to Design]
    R6 --> R8[R8 Stage Gates + Outcome Packs]
    R7 --> R8
    R4 --> R9[R9 Founder / Engineer Mode]
    R8 --> R10[R10 Final Studio Integration]
    R9 --> R10
    R10 --> R11[R11 Copilot Demotion + Fallback Clarity]
```

**Ship rule:** one epic per PR, each independently deployable and smoke-tested; keep all 386+ frontend and backend provenance tests green; never break the no-silent-mutation invariant.

*End of document. No code has been written; existing files are unchanged.*
