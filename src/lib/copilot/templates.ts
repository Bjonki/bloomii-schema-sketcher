import { genId } from "@/data/ids";
import type { Block, Project } from "@/types/schema";
import type { CopilotAction, CopilotActionCard, CopilotIntent } from "./copilotTypes";

/** The standing reminder appended to Copilot outputs. */
export const COPILOT_DISCLAIMER =
  "This is a design-review sketch, not a manufacturing-ready schematic. Have a qualified electronics engineer review everything before any prototype or manufacture.";

/** Prompt buttons shown in the Copilot panel. */
export const PROMPT_BUTTONS: { intent: CopilotIntent; label: string }[] = [
  { intent: "critique", label: "Critique current design" },
  { intent: "missing_test_points", label: "Find missing test points" },
  { intent: "scope_creep", label: "Find scope creep" },
  { intent: "expert_prompt", label: "Prepare expert review prompt" },
  { intent: "pcb_prompt", label: "Prepare PCB designer prompt" },
  { intent: "rev_checklist", label: "Generate Rev 0.1 checklist" },
  { intent: "top_risks", label: "Explain top 5 risks" },
  { intent: "simplify", label: "Simplify this design" },
  { intent: "battery", label: "Should battery be included?" },
  { intent: "light_sensor", label: "Should light sensor stay in Rev 0.1?" },
  { intent: "soil_review", label: "Review soil probe architecture" },
  { intent: "pinmap_review", label: "Review ESP32 pin map" },
  { intent: "greenhouse_reliability", label: "Review greenhouse reliability" },
  { intent: "sprint_tasks", label: "Generate next sprint tasks" },
  { intent: "decisions_blocking", label: "What decisions block Rev 0.1?" },
  { intent: "decisions_defer", label: "What can we safely defer?" },
  { intent: "decisions_test", label: "What should we test before schematic?" },
  { intent: "decisions_smallest_tests", label: "Smallest test for each decision" },
  { intent: "decisions_expert", label: "What should we ask an expert?" },
  { intent: "components_blocking", label: "Which components block PCB Rev 0.1?" },
  { intent: "components_vague", label: "Which mappings are too vague?" },
  { intent: "components_prototype_risk", label: "Which prototype parts are risky for pilot?" },
  { intent: "components_exact_parts", label: "What exact parts before KiCad?" },
  { intent: "components_expert_questions", label: "Component questions for an engineer" },
  { intent: "pcb_critical", label: "Which layout constraints are most critical?" },
  { intent: "pcb_designer_first", label: "What should the PCB designer know first?" },
  { intent: "pcb_bad_sensor", label: "What could cause bad sensor readings?" },
  { intent: "pcb_wifi_fail", label: "What could make Wi-Fi fail?" },
  { intent: "pcb_open", label: "Which PCB constraints are still open?" },
  { intent: "fw_ready", label: "Is the firmware skeleton ready?" },
  { intent: "fw_pin_risks", label: "What firmware pin risks exist?" },
  { intent: "fw_verify", label: "What should the firmware engineer verify?" },
  { intent: "fw_libraries", label: "Which sensor libraries need selection?" },
  { intent: "fw_telemetry_missing", label: "What telemetry fields are missing?" },
  { intent: "fw_bringup", label: "What bring-up order should we follow?" },
  { intent: "tc_complete", label: "Is the telemetry contract complete?" },
  { intent: "tc_missing_fields", label: "Which hardware fields are missing?" },
  { intent: "tc_store_first", label: "What should the backend store first?" },
  { intent: "tc_alert_fields", label: "What fields are needed for alerts?" },
  { intent: "tc_future_fields", label: "Which telemetry fields are future-only?" },
  { intent: "tc_stale", label: "How do we keep stale data from appearing current?" },
  { intent: "tp_before_pcb", label: "What tests should we run before PCB?" },
  { intent: "tp_block_pilot", label: "What tests block pilot readiness?" },
  { intent: "tp_risk_coverage", label: "Which risks have no test coverage?" },
  { intent: "tp_smallest", label: "Smallest test for battery/Wi-Fi/soil/enclosure?" },
  { intent: "tp_stop_manufacturing", label: "What failed tests should stop manufacturing?" },
  { intent: "pp_ready_5board", label: "Are we ready for a 5-board run?" },
  { intent: "pp_ready_pilot", label: "Are we ready for 10\u201320 pilot units?" },
  { intent: "pp_stop_gates", label: "What stop gates remain?" },
  { intent: "pp_incomplete", label: "What parts of the pilot pack are incomplete?" },
  { intent: "pp_fix_before_money", label: "What should we fix before spending money?" },
  { intent: "pp_support_problems", label: "What support problems should we expect?" },
];

export const INTENT_LABEL: Record<CopilotIntent, string> = {
  critique: "Architecture critique",
  missing_test_points: "Missing test points",
  scope_creep: "Scope creep",
  expert_prompt: "Expert-review prompt",
  pcb_prompt: "PCB designer prompt",
  rev_checklist: "Rev 0.1 checklist",
  top_risks: "Top risks",
  simplify: "Simplification advisor",
  battery: "Battery decision",
  light_sensor: "Light sensor decision",
  soil_review: "Soil probe review",
  pinmap_review: "ESP32 pin-map review",
  greenhouse_reliability: "Greenhouse reliability",
  sprint_tasks: "Next sprint tasks",
  readiness: "Expert-review readiness",
  decisions_blocking: "Decisions blocking Rev 0.1",
  decisions_defer: "Safe to defer",
  decisions_test: "Test before schematic",
  decisions_smallest_tests: "Smallest tests",
  decisions_expert: "Ask an expert",
  components_blocking: "Components blocking Rev 0.1",
  components_vague: "Vague component mappings",
  components_prototype_risk: "Prototype parts risky for pilot",
  components_exact_parts: "Exact parts before KiCad",
  components_expert_questions: "Component questions for an engineer",
  pcb_critical: "Most critical PCB constraints",
  pcb_designer_first: "PCB designer priorities",
  pcb_bad_sensor: "Bad sensor reading causes",
  pcb_wifi_fail: "Wi-Fi failure causes",
  pcb_open: "Open PCB constraints",
  fw_ready: "Firmware skeleton readiness",
  fw_pin_risks: "Firmware pin risks",
  fw_verify: "Firmware verification list",
  fw_libraries: "Sensor libraries to select",
  fw_telemetry_missing: "Telemetry contract gaps",
  fw_bringup: "Bring-up order",
  tc_complete: "Telemetry contract completeness",
  tc_missing_fields: "Missing hardware fields",
  tc_store_first: "Backend storage priorities",
  tc_alert_fields: "Alert fields",
  tc_future_fields: "Future-only fields",
  tc_stale: "Stale-data handling",
  tp_before_pcb: "Tests before PCB",
  tp_block_pilot: "Pilot-blocking tests",
  tp_risk_coverage: "Test coverage gaps",
  tp_smallest: "Smallest tests",
  tp_stop_manufacturing: "Manufacturing stop tests",
  pp_ready_5board: "5-board run readiness",
  pp_ready_pilot: "Pilot unit readiness",
  pp_stop_gates: "Remaining stop gates",
  pp_incomplete: "Incomplete pilot pack",
  pp_fix_before_money: "Fix before spending",
  pp_support_problems: "Expected support problems",
};

// ---------- factories ----------

export function makeAction(partial: Omit<CopilotAction, "id">): CopilotAction {
  return { id: genId("act"), ...partial };
}

export function makeCard(partial: Omit<CopilotActionCard, "id">): CopilotActionCard {
  return { id: genId("card"), ...partial };
}

// ---------- project helpers ----------

export function activeBlocks(project: Project): Block[] {
  return project.blocks.filter((b) => b.status !== "excluded");
}

export function findBlock(project: Project, id: string): Block | undefined {
  return project.blocks.find((b) => b.id === id);
}

export function hasBlock(project: Project, id: string): boolean {
  return project.blocks.some((b) => b.id === id && b.status !== "excluded");
}

/** True if any block's text mentions a keyword without a leading negation. */
export function mentions(project: Project, keyword: string): boolean {
  const kw = keyword.toLowerCase();
  return activeBlocks(project).some((b) => {
    const text = `${b.name} ${b.description ?? ""} ${b.notes ?? ""} ${b.candidateComponents.join(" ")}`.toLowerCase();
    const idx = text.indexOf(kw);
    if (idx === -1) return false;
    const before = text.slice(Math.max(0, idx - 14), idx);
    return !/(no|not|without|exclude|excluded|avoid|never)\s*[-:—]?\s*$/.test(before);
  });
}

export function blockText(b: Block): string {
  return `${b.name} ${b.description ?? ""} ${b.notes ?? ""} ${b.layoutHints.join(" ")} ${b.schematicHints.join(" ")}`;
}

/** Compose a bullet section. */
export function bullets(items: string[]): string {
  return items.map((i) => `- ${i}`).join("\n");
}

/** Compose a numbered section. */
export function numbered(items: string[]): string {
  return items.map((i, idx) => `${idx + 1}. ${i}`).join("\n");
}
