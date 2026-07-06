import type { Tone } from "@/components/ui";
import type { CockpitInput, EngineeringCockpit } from "@/lib/cockpit";
import type { GraphIndex, HardwareGraph } from "@/lib/graph";
import type { RuleResult, RuleStage } from "@/lib/rules";
import type { ImpactContext, ImpactScenario } from "@/lib/impact";
import type { HardwareRevision } from "@/lib/revisions";

/**
 * Engineering Copilot 2.0 — a grounded, deterministic hardware engineering
 * assistant. Answers are derived from the project's structured data, the
 * Hardware Knowledge Graph, the Design Rule Engine, Impact Analysis and the
 * Execution Cockpit readiness state.
 *
 * Hardware-only. It redirects customer/pricing/GTM/investor/marketing/mobile-UX
 * questions as out of scope, and never claims manufacturing readiness.
 */

export const COPILOT_DISCLAIMER =
  "Grounded in the project's captured data only. Conservative by design — it speaks in expert-review / PCB-prep / prototype / pilot-prep terms and never claims compliance, certification or manufacturing readiness.";

// ---------- intents ----------

export const COPILOT_INTENTS = [
  "readiness_check",
  "pcb_readiness",
  "expert_review_readiness",
  "prototype_readiness",
  "pilot_readiness",
  "what_blocks_next_stage",
  "explain_rule_failure",
  "explain_fmea_risk",
  "trace_requirement",
  "impact_question",
  "remove_or_defer_feature",
  "change_component",
  "change_pin",
  "review_scope_creep",
  "review_sensor_trust",
  "review_power_budget",
  "review_enclosure",
  "review_soil_probe",
  "review_esp32",
  "review_telemetry",
  "review_firmware",
  "review_tests",
  "review_expert_feedback",
  "generate_expert_prompt",
  "generate_pcb_designer_prompt",
  "generate_next_actions",
  "out_of_scope",
] as const;
export type CopilotIntent = (typeof COPILOT_INTENTS)[number];

export type Confidence = "low" | "medium" | "high";

export const GROUNDING_SOURCE_TYPES = [
  "graph_node",
  "design_rule",
  "fmea_item",
  "traceability_gap",
  "revision",
  "impact_result",
  "module",
  "readiness",
  "expert_feedback",
  "scope_decision",
] as const;
export type GroundingSourceType = (typeof GROUNDING_SOURCE_TYPES)[number];

// ---------- action cards ----------

export const ACTION_CARD_TYPES = [
  "create_change_request",
  "create_test_suggestion",
  "create_pcb_constraint_suggestion",
  "create_fmea_mitigation_suggestion",
  "create_expert_prompt",
  "generate_impact_report",
  "run_impact",
  "open_module",
  "export_blocker_report",
  "mark_deferred",
  "suppress_rule",
  "add_traceability_link",
  "generate_pcb_prompt",
] as const;
export type ActionCardType = (typeof ACTION_CARD_TYPES)[number];

export interface CopilotActionCard {
  id: string;
  type: ActionCardType;
  label: string;
  detail: string;
  /** Store section id to open, if the action navigates. */
  section?: string;
  /** Free-form payload (scenario id, rule code, node id, prompt text…). */
  payload: Record<string, string>;
  /** Safe = pure navigation / suggestion. Unsafe actions require confirmation. */
  safe: boolean;
}

// ---------- entities ----------

export interface CopilotQuestion {
  id: string;
  text: string;
  selectedNodeIds: string[];
  currentPageContext: string;
  intent: CopilotIntent;
  createdAt: string;
}

export interface Grounding {
  sourceType: GroundingSourceType;
  sourceId: string;
  label: string;
  summary: string;
}

export interface CopilotAnswer {
  id: string;
  questionId: string;
  intent: CopilotIntent;
  answer: string;
  confidence: Confidence;
  grounding: Grounding[];
  relatedNodeIds: string[];
  ruleResultIds: string[];
  impactScenarioIds: string[];
  actionCards: CopilotActionCard[];
  warnings: string[];
  nextActions: string[];
  createdAt: string;
}

// ---------- context + provider ----------

export interface CopilotContext {
  input: CockpitInput;
  graph: HardwareGraph;
  index: GraphIndex;
  ruleResults: RuleResult[];
  cockpit: EngineeringCockpit;
  impactCtx: ImpactContext;
  predefinedScenarios: ImpactScenario[];
  currentRevision: HardwareRevision | undefined;
  currentStage: RuleStage;
}

export interface CopilotProvider {
  name: string;
  generateAnswer(question: CopilotQuestion, context: CopilotContext): Promise<CopilotAnswer>;
}

// ---------- labels ----------

export const INTENT_LABEL: Record<CopilotIntent, string> = {
  readiness_check: "Readiness check",
  pcb_readiness: "PCB-prep readiness",
  expert_review_readiness: "Expert-review readiness",
  prototype_readiness: "Prototype readiness",
  pilot_readiness: "Pilot-prep readiness",
  what_blocks_next_stage: "What blocks the next stage",
  explain_rule_failure: "Explain a rule failure",
  explain_fmea_risk: "Explain an FMEA risk",
  trace_requirement: "Trace a requirement",
  impact_question: "Impact question",
  remove_or_defer_feature: "Remove / defer a feature",
  change_component: "Change a component",
  change_pin: "Change a pin",
  review_scope_creep: "Scope-creep review",
  review_sensor_trust: "Sensor trust review",
  review_power_budget: "Power budget review",
  review_enclosure: "Enclosure review",
  review_soil_probe: "Soil probe review",
  review_esp32: "ESP32 review",
  review_telemetry: "Telemetry review",
  review_firmware: "Firmware review",
  review_tests: "Test plan review",
  review_expert_feedback: "Expert feedback review",
  generate_expert_prompt: "Generate expert-review prompt",
  generate_pcb_designer_prompt: "Generate PCB designer prompt",
  generate_next_actions: "Next hardware actions",
  out_of_scope: "Out of scope",
};

export const CONFIDENCE_TONE: Record<Confidence, Tone> = {
  low: "slate",
  medium: "amber",
  high: "green",
};

export const GROUNDING_TYPE_LABEL: Record<GroundingSourceType, string> = {
  graph_node: "Graph node",
  design_rule: "Design rule",
  fmea_item: "FMEA item",
  traceability_gap: "Traceability gap",
  revision: "Revision",
  impact_result: "Impact result",
  module: "Module",
  readiness: "Readiness",
  expert_feedback: "Expert feedback",
  scope_decision: "Scope decision",
};

export const GROUNDING_TYPE_TONE: Record<GroundingSourceType, Tone> = {
  graph_node: "slate",
  design_rule: "orange",
  fmea_item: "red",
  traceability_gap: "amber",
  revision: "blue",
  impact_result: "violet",
  module: "green",
  readiness: "green",
  expert_feedback: "amber",
  scope_decision: "violet",
};

/** Topics that are explicitly out of scope for the Schematic Sketcher Copilot. */
export const OUT_OF_SCOPE_TERMS = [
  "customer", "pricing", "price", "cost to sell", "revenue", "investor", "funding", "raise",
  "marketing", "gtm", "go to market", "go-to-market", "partner pipeline", "sales", "brand",
  "branding", "mobile app ux", "app ux", "ui design", "figma", "landing page", "positioning",
  "€", "$149", "subscription price", "market size",
];

export const OUT_OF_SCOPE_MESSAGE =
  "This Schematic Sketcher Copilot is scoped to hardware engineering. That topic belongs in another Bloomii module.";
