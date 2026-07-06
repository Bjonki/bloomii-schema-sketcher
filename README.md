# Bloomii Schematic Sketcher

A **local-first web app** that helps an early-stage hardware founder turn a
structured hardware architecture brief into a **schematic-style planning artifact**
before involving electronics experts.

> ⚠️ **This is not a professional EDA tool and does not claim manufacturable PCB
> readiness.** Every electronics design must be reviewed by a qualified engineer
> before manufacture.

The first default project is **Bloomii for Greenhouses** — a USB-C powered ESP32
greenhouse monitor.

## What it does

- Structured hardware architecture (blocks, ports, nets, power rails)
- Schematic-style SVG sketch with five views (System / Power / Sensor / Debug / Risk)
- Block diagram + connection/net tables
- BOM draft, firmware pin map, test-point list
- 32 validation rules (info / warning / error / critical)
- Brief Importer: paste a hardware brief → deterministic, transparent local parser
  (no API) that detects blocks/exclusions/risks/decisions, shows its assumptions,
  and merges (with a diff) or replaces the project
- Bloomii Decision Engine (product/hardware strategy): 12 default MVP decisions with
  apply-recommendation actions, filters, and a Rev 0.1 **review-readiness score**
  (review readiness, not manufacture readiness)
- Auto-generated expert-review pack + risk register
- Hardware Copilot (deterministic advisor) + a professional export system:
  24-section Markdown review pack, SVG diagram, Mermaid, CSV (BOM / netlist /
  pin map / test points), JSON project export+import, a SKiDL-style Python draft,
  and expert-review + PCB-designer prompts — every artifact carries the
  "architecture sketch / not manufacturing-ready" disclaimer

## What it does NOT do

- It is **not** an EDA/PCB tool and produces **no** `.kicad_sch` or Gerbers.
- It does **not** verify electrical correctness — the validation rules are
  heuristics, not an ERC.
- It does **not** claim any output is safe, certified, or manufacturable.

## Hardware Execution Cockpit — the guided workflow

The **Execution Cockpit** (the default landing dashboard) ties every module into
one execution-focused workflow that moves Bloomii from concept → expert-review-ready
package → prototype → pilot-prep. It never claims "manufacturing ready" — it only
reports **expert-review readiness**, **prototype readiness** and **pilot-prep
readiness**.

The workflow / pipeline:

1. **Architecture** — blocks, ports, nets, power rails, validation engine.
2. **Decision Engine** — resolve the Rev 0.1 product/hardware decisions.
3. **Component Mapping** — map blocks to candidate parts, KiCad symbols/footprints,
   SKiDL placeholders (exact parts stay TODO until a human confirms them).
4. **EDA Export** — SKiDL draft, KiCad handoff scaffold, netlist, mapping report
   (robust intermediate exports, never a fake `.kicad_sch`).
5. **PCB Constraints** — antenna keepout, power, sensor placement, soil analog,
   debug/test, mechanical/enclosure — plus a visual zone map.
6. **Firmware Skeleton** — PlatformIO/Arduino starter project derived from the pin
   map + telemetry contract, with a bring-up checklist.
7. **Telemetry Contract** — payload schema (TypeScript + Zod), OpenAPI, SQL,
   freshness rules, alert inputs, backend ingestion pseudocode.
8. **Prototype Test Plan** — 5 phases (module → PCB bring-up → enclosure →
   greenhouse → pilot precheck) with a coverage matrix and run sheets.
9. **Pilot Pack** — a controlled pilot manufacturing + assembly pack with risk
   gates that stay STOP until first bring-up passes.

The cockpit computes a **readiness score per category**
(`not_started · weak · developing · review_ready · blocked`), runs **cross-module
consistency checks** (sensors ↔ telemetry, pin map ↔ firmware, component mapping ↔
EDA, test plan ↔ risks, excluded features ↔ everything downstream), surfaces
**blocking issues**, **top risks**, **blocking decisions**, and **3–7 recommended
next actions**, and can **Export the full execution pack** — a bundle of
`hardware_review_pack.md`, `schematic_sketch.svg`, `component_mapping_report.md`,
`skidl_draft.py`, `kicad_handoff_readme.md`, `pcb_layout_constraints.md`,
`firmware_skeleton.txt`, `telemetry_contract.md`, `telemetry_schema.ts`,
`prototype_test_plan.md`, `pilot_manufacturing_pack.md`, `expert_review_prompt.txt`,
`pcb_designer_prompt.txt`, `decision_log.md`, `readiness_summary.md` plus an
`execution_pack_manifest.json`.

The tone is deliberately strict: it will say *"Ready for expert review"*,
*"Ready for module prototype"*, *"Blocked by missing exact component footprints"*
and *"Pilot pack should remain a draft until board bring-up passes"* — and it will
**never** say a design is ready for PCB manufacture.


## Tech stack

Vite · React · TypeScript (strict) · Tailwind CSS · Zod · Zustand · Lucide React.
No backend, no paid APIs, local browser storage only.

## Run locally

```bash
cd bloomii-schematic-sketcher
npm install
npm run dev        # http://localhost:5173
npm run build      # typecheck + production build
npm test           # unit tests (validation + exporters)
```

## Reset the default Bloomii project

Click **Reset default** in the top bar. Your project autosaves to `localStorage`;
resetting rebuilds the deterministic default Bloomii MVP project.

## Export the review pack

Open the **Export** panel and choose **Markdown review pack** (18 sections) or any
of the JSON / SVG / CSV / Mermaid exports. Use **Copy review prompt** to paste a
ready-made brief for an electronics engineer. Everything is generated in-browser.

## Interpret validation warnings

Severities, most to least urgent:

- **Critical** — blocking architecture problems (no MCU, no 3.3V rail, no common
  GND, unprotected soil ADC, forbidden/mains features). Fix before any review.
- **Error** — likely-wrong items (missing debug access, ADC2-with-Wi-Fi, missing
  antenna keepout, missing UART debug, no I2C pull-ups).
- **Warning** — advisories (missing notes, missing test points, deferred features).
- **Info** — informational.

Open the **Validation** panel, then **Highlight on canvas →** to jump to the block a
finding relates to.

## Project structure

```text
src/
  types/schema.ts          # Zod schemas + inferred TS types (source of truth)
  data/defaultProject.ts   # createDefaultBloomiiProject()
  data/ids.ts              # id + timestamp helpers
  lib/layout.ts            # geometry, routing, zones, views, theme
  lib/validation.ts        # 32-rule validation engine
  lib/reviewQuestions.ts   # review-question generator
  lib/exporters/           # markdown, csv, mermaid, svg, review prompt, json
  store/useProjectStore.ts # Zustand store + localStorage persistence
  components/
    layout/                # Sidebar, TopBar, Inspector
    canvas/                # SchematicCanvas (SVG renderer)
    panels/                # one component per section
    ui.tsx, options.ts     # reusable primitives + select options
  App.tsx                  # shell (sidebar · workspace · inspector)
```

## Safety note

All generated electronics designs are **architecture sketches for expert review**.
They must be validated by a qualified electronics engineer before any prototype,
certification, or manufacture. Do not treat any output as production-ready.
