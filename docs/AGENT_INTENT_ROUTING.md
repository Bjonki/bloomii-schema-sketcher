# Agent Intent Routing & Conversational Answer Contract

**Status:** Implemented (backend + frontend). Live on dev.
**Date:** 2026-07-06
**Endpoint:** `POST /agents/ask`
**Scope:** Hardware + greenhouse-product only. Proposal-only — no silent project mutation.

## Why
The live Azure OpenAI agent was connected, but the UX still behaved like a raw
specialist runner: asking *"Give me a pancake recipe?"* while the Hardware Design
Reviewer was selected returned hardware PCB blockers. The Agent Intent Router makes
the primary assistant understand intent, stay in scope, and route to the right
specialist — while preserving the specialist agents as an advanced tool.

## The two modes
1. **Ask Bloomii** (default, Agent Home) — one text box. The router classifies the
   message and answers conversationally, routing to specialists under the hood.
2. **Specialist Agent Runner** (advanced, Hardware AI Agents page) — unchanged; the
   user manually selects Hardware Design Reviewer, PCB Constraint Reviewer, etc.

## Classification (deterministic, no model call)
`backend/app/agents/intent_router.py :: classify_intent(message)` scores the message
against keyword sets and question shape. It never makes a paid call just to route, so
it is fast, free, and fully testable offline.

### Intent categories
`hardware_readiness`, `pcb_constraints`, `component_or_datasheet`, `fmea_or_risk`,
`test_plan`, `expert_feedback`, `manufacturing_or_pilot`, `project_guidance`,
`bloomii_product_strategy`, `plant_care_greenhouse_guidance`, `app_usage_help`,
`out_of_scope`, `ambiguous`.

### Classification fields
`intent`, `confidence`, `reason`, `recommendedAgent`, `requiresRetrieval`,
`requiresLiveAi`, `allowProjectActions`, `responseMode`
(`conversational` | `specialist_review` | `proposal` | `clarification` | `scope_guard`).

### Routing map
| Intent | Recommended agent | Response mode |
|---|---|---|
| hardware_readiness | Hardware Design Reviewer | specialist_review (imperative) / conversational (explanatory) |
| pcb_constraints | PCB Constraint Reviewer | specialist_review / conversational |
| component_or_datasheet | Component / Datasheet Analyst | specialist_review / conversational (retrieval) |
| fmea_or_risk | FMEA Risk Analyst | specialist_review / conversational |
| test_plan | Test Plan Analyst | specialist_review / conversational |
| expert_feedback | Expert Feedback Triage | specialist_review / conversational |
| manufacturing_or_pilot | Manufacturing Pack Reviewer | specialist_review / conversational |
| project_guidance | Engineering Copilot (Cloud) | conversational |
| bloomii_product_strategy | — | conversational |
| plant_care_greenhouse_guidance | — | conversational (retrieval) |
| app_usage_help | — | conversational |
| out_of_scope | — | scope_guard (deterministic) |
| ambiguous | — | clarification (deterministic) |

*Explanatory phrasing* (why / what / how / explain / can we…) keeps hardware questions
**conversational** (an explanation) instead of running a specialist review.

## `POST /agents/ask`
**Request**
```json
{ "projectId": "cp_…", "revisionId": "0.1", "message": "…",
  "requireLiveAi": true, "requireGrounding": false, "mode": "auto",
  "projectContext": { } }
```
`projectContext` is an optional read-only snapshot (same shape the Specialist Runner
sends) so in-scope answers can surface real grounded findings.

**Response**
```json
{ "answer": "…", "intent": { … }, "aiProvenance": { … },
  "retrievalProvenance": { "searchUsed": true, "groundedSourcesCount": 0, "sources": [] },
  "findings": [], "proposedActions": [], "suggestedNextPrompts": [], "scopeGuarded": false }
```

### Rules enforced
- **Out-of-scope** → warm deterministic scope guard. No hardware tools, no findings,
  no proposals. Provenance is honest: `provider: "unknown"`, `liveModelCall: false`.
- **Ambiguous** → one short clarifying question (deterministic, no model call).
- **In-scope** → grounded conversational answer via the live model. Specialist reviews
  additionally return grounded `findings` + `proposedActions`.
- **`requireLiveAi: true`** → if the live call is unavailable, the endpoint returns
  **502** — never a silent fallback.
- **Every answer carries provenance** (live/fallback/local) or a deterministic guard
  provenance. Proposals are always proposals; nothing mutates project state.

## Conversational answer contract
In-scope explanatory answers follow:
1. Direct answer 2. Why it matters 3. Recommended next step 4. Evidence/provenance
5. Proposed actions (if any).

Plant-care answers follow: **What I see / Why it matters / What I recommend / What to
check manually** — warm, calm, practical, honest about uncertainty.

The frontend shows the `answer` (answerSummary) **prominently above** findings and
proposed actions, with the `AiSourceBadge` always visible.

## Files
- `backend/app/agents/intent_types.py` — enums + request/response models.
- `backend/app/agents/intent_router.py` — `classify_intent()` + `run_ask()`.
- `backend/app/agents/agent_orchestrator.py` — `analyze_context()` public wrapper.
- `backend/app/routes/agents.py` — `POST /agents/ask` (+ audit).
- `src/lib/agents/agentTypes.ts` — `AskRequest`/`AskResponse`/`IntentClassification`.
- `src/lib/agents/agentClient.ts` — `ask()`.
- `src/lib/agentHome/useLiveAgent.ts` — `ask()` hook method.
- `src/components/agentHome/AgentHomePage.tsx` — Ask Bloomii UI + Specialist Runner link.

## Tests
- `backend/tests/test_intent_router.py` — pancake→out_of_scope (no blockers/actions),
  PCB-prep→hardware readiness with blockers, soil-probe→retrieval/conversational,
  remove-light-sensor→hardware routing, ambiguous→clarification, `requireLiveAi`→502,
  out-of-scope→no proposals.
- `src/lib/agents/agents.test.ts` — `ask()` parses routed hardware answer (answer +
  provenance + findings) and out-of-scope scope guard (no findings/actions).

## Known limitations
- Classification is keyword/shape-based (deterministic). It is intentionally simple and
  free; unusual phrasings may misroute. It never calls a model to classify.
- `/agents/ask` conversational answers are not persisted as `AgentRun` history yet.
- Findings on the ask path come from the deterministic analyzer over `projectContext`
  (same as the Specialist Runner); knowledge-lake grounding depends on ingested docs.
