# AI Agent Guardrails

Bloomii's AI agents are **advisors**, not authors. These guardrails are enforced
across the datasheet, feedback, FMEA, test-intelligence, agent-orchestrator, and
Copilot pipelines.

## Non-negotiable rules

1. **AI proposes; humans approve.** No AI output is applied silently. Every
   suggestion lands in the **AI Suggestions Inbox** as `new` and must be
   explicitly approved and converted.
2. **Deterministic rules are the source of hard blockers.** AI cannot clear a
   deterministic blocker; it can only add context or propose work.
3. **Grounded output.** Cloud answers are grounded via RAG with citations.
   Ungrounded/fallback answers are labeled as such.
4. **Hardware-only scope.** Agents refuse marketing, pricing, GTM, or
   certification tasks. See [HARDWARE_ONLY_SCOPE.md](HARDWARE_ONLY_SCOPE.md).
5. **Everything is audited.** Agent runs and MCP tool calls produce audit events.

## The suggestions inbox

Suggestions are collected from: datasheet extraction, the expert-feedback
classifier, the FMEA enricher, the test-gap analyzer, agent runs, cloud Copilot,
and the **local deterministic analyzer** (so the inbox is useful offline too).

Each suggestion can be **approved**, **rejected**, **edited**, or **converted**
into a real engineering artifact:

- Risk
- FMEA item
- Test case
- PCB constraint (created as `needs_expert_review`)
- Component note
- Revision change
- Expert-feedback item

Converting always produces a **proposal that still requires expert review** —
never a finished, trusted artifact.

## MCP + agents

Agents reach external tools only through the **DEFAULT DENY** MCP gateway. Write
or high-risk tool calls require human approval. See [MCP_GATEWAY.md](MCP_GATEWAY.md).
