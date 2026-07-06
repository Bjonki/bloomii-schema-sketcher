# Hardware-Only Scope

Bloomii Schematic Sketcher is a **hardware-engineering** tool. Every module,
agent, pipeline, and cloud capability stays inside that scope.

## In scope

- Architecture sketching, blocks, connections, BOM, pin maps, test points
- Design rules, impact analysis, knowledge graph, traceability
- Revisions, expert feedback, FMEA
- Electrical budget, enclosure / mechanical co-design, sensor quality
- Bring-up, compliance **pre-check awareness** (not certification)
- Component mapping, EDA export, PCB constraints, firmware skeleton
- Telemetry contract, test plan, pilot pack
- Datasheet intelligence, test intelligence, AI-enhanced reasoning
- Azure backbone, RAG knowledge lake, agent orchestrator, secure MCP gateway

## Explicitly out of scope

- Marketing, branding, go-to-market, pricing, sales
- Business/financial modelling
- **Manufacturing-ready** guarantees
- **Certification / compliance claims** (CE, FCC, UL, etc.)
- Any assertion that a design is safe to manufacture without expert review

## Enforced everywhere

- The app header and every export carry the disclaimer:
  *"Architecture sketch — not a manufacturing-ready schematic. Every electronics
  design must be reviewed by a qualified engineer before manufacture."*
- AI agents refuse out-of-scope tasks.
- The MCP custom server exposes only hardware-scoped, proposal-only tools.
- The full cloud execution pack repeats these disclaimers and is labeled an
  engineering-review bundle, not a release.

Compliance features are **awareness aids** to prompt the right expert reviews —
they never assert conformity.
