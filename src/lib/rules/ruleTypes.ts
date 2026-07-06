import type { Tone } from "@/components/ui";
import type { Project } from "@/types/schema";
import type { CockpitInput } from "@/lib/cockpit";
import type { GraphIndex, HardwareGraph } from "@/lib/graph";
import type { HardwareRevision } from "@/lib/revisions";
import type { Decision } from "@/types/schema";

/**
 * Design Rule Engine 2.0 — a typed, explainable, stage-aware hardware design
 * rule engine that evaluates Bloomii readiness from project state + the
 * Hardware Knowledge Graph.
 *
 * Conservative by design: rules flag engineering gaps and scope violations. They
 * never assert compliance, certification, or manufacturing readiness.
 */

export const RULES_DISCLAIMER =
  "Engineering design-rule checks for planning only. Passing rules is NOT compliance, certification, or manufacturing readiness — it means the captured design data has no flagged gaps for the selected stage.";

// ---------- enums ----------

export const RULE_CATEGORIES = [
  "architecture",
  "power",
  "esp32_mcu",
  "rf_antenna",
  "sensors",
  "soil_probe",
  "light_sensor",
  "temp_humidity",
  "analog",
  "digital_bus",
  "debug_test",
  "firmware",
  "telemetry",
  "pcb_layout",
  "mechanical",
  "enclosure",
  "fmea_risk",
  "expert_feedback",
  "traceability",
  "revision_control",
  "manufacturing",
  "compliance_awareness",
  "scope_control",
  "pilot_readiness",
] as const;
export type RuleCategory = (typeof RULE_CATEGORIES)[number];

export const RULE_STAGES = [
  "concept",
  "module_prototype",
  "expert_review",
  "pcb_prep",
  "pcb_bringup",
  "greenhouse_test",
  "pilot_prep",
  "future",
] as const;
export type RuleStage = (typeof RULE_STAGES)[number];

export const RULE_SEVERITIES = ["info", "warning", "error", "critical"] as const;
export type RuleSeverity = (typeof RULE_SEVERITIES)[number];

export const BLOCKING_STAGES = [
  "none",
  "expert_review",
  "pcb_prep",
  "pcb_manufacture",
  "bringup",
  "greenhouse_test",
  "pilot",
] as const;
export type BlockingStage = (typeof BLOCKING_STAGES)[number];

export const RULE_STATUSES = ["pass", "fail", "warning", "suppressed", "not_applicable"] as const;
export type RuleStatus = (typeof RULE_STATUSES)[number];

export const SUPPRESSION_EXPIRY_STAGES = [
  "expert_review",
  "pcb_prep",
  "pcb_manufacture",
  "bringup",
  "greenhouse_test",
  "pilot",
  "never",
] as const;
export type SuppressionExpiryStage = (typeof SUPPRESSION_EXPIRY_STAGES)[number];

// ---------- entities ----------

export interface DesignRule {
  id: string;
  ruleCode: string;
  title: string;
  description: string;
  category: RuleCategory;
  appliesToStages: RuleStage[];
  defaultSeverity: RuleSeverity;
  blockingStage: BlockingStage;
  enabledByDefault: boolean;
  evaluatorKey: string;
  rationale: string;
  suggestedFixes: string[];
  relatedRequirementCodes: string[];
  tags: string[];
}

export interface RuleResult {
  id: string;
  ruleId: string;
  ruleCode: string;
  title: string;
  category: RuleCategory;
  severity: RuleSeverity;
  status: RuleStatus;
  message: string;
  explanation: string;
  affectedNodeIds: string[];
  affectedArtifactRefs: string[];
  suggestedFixes: string[];
  blockingStage: BlockingStage;
  suppressionId: string | null;
  createdAt: string;
}

export interface RuleSuppression {
  id: string;
  ruleId: string;
  affectedNodeIds: string[];
  reason: string;
  acceptedBy: string;
  appliesToRevisionId: string;
  expiresAtStage: SuppressionExpiryStage;
  createdAt: string;
  notes: string;
}

export interface RuleContext {
  project: Project;
  input: CockpitInput;
  graph: HardwareGraph;
  index: GraphIndex;
  currentRevision: HardwareRevision | undefined;
  currentStage: RuleStage;
  decisions: Decision[];
  suppressions: RuleSuppression[];
}

// ---------- stage timelines ----------

export const STAGE_TIMELINE: Record<RuleStage, number> = {
  concept: 0,
  module_prototype: 1,
  expert_review: 2,
  pcb_prep: 3,
  pcb_bringup: 4,
  greenhouse_test: 5,
  pilot_prep: 6,
  future: 7,
};

export const BLOCKING_TIMELINE: Record<BlockingStage, number> = {
  none: 99,
  expert_review: 2,
  pcb_prep: 3,
  pcb_manufacture: 3.5,
  bringup: 4,
  greenhouse_test: 5,
  pilot: 6,
};

export const EXPIRY_TIMELINE: Record<SuppressionExpiryStage, number> = {
  expert_review: 2,
  pcb_prep: 3,
  pcb_manufacture: 3.5,
  bringup: 4,
  greenhouse_test: 5,
  pilot: 6,
  never: 999,
};

// ---------- labels + tones ----------

export const STAGE_LABEL: Record<RuleStage, string> = {
  concept: "Concept",
  module_prototype: "Module prototype",
  expert_review: "Expert review",
  pcb_prep: "PCB prep",
  pcb_bringup: "PCB bring-up",
  greenhouse_test: "Greenhouse test",
  pilot_prep: "Pilot prep",
  future: "Future",
};

export const BLOCKING_STAGE_LABEL: Record<BlockingStage, string> = {
  none: "Non-blocking",
  expert_review: "Blocks expert review",
  pcb_prep: "Blocks PCB prep",
  pcb_manufacture: "Blocks PCB manufacture",
  bringup: "Blocks bring-up",
  greenhouse_test: "Blocks greenhouse test",
  pilot: "Blocks pilot",
};

export const SEVERITY_TONE: Record<RuleSeverity, Tone> = {
  info: "blue",
  warning: "amber",
  error: "orange",
  critical: "red",
};

export const STATUS_TONE: Record<RuleStatus, Tone> = {
  pass: "green",
  fail: "red",
  warning: "amber",
  suppressed: "violet",
  not_applicable: "slate",
};

export const STATUS_LABEL: Record<RuleStatus, string> = {
  pass: "Pass",
  fail: "Fail",
  warning: "Warning",
  suppressed: "Suppressed",
  not_applicable: "N/A",
};

export const CATEGORY_LABEL: Record<RuleCategory, string> = {
  architecture: "Architecture",
  power: "Power",
  esp32_mcu: "ESP32 / MCU",
  rf_antenna: "RF / Antenna",
  sensors: "Sensors",
  soil_probe: "Soil probe",
  light_sensor: "Light sensor",
  temp_humidity: "Temp / RH",
  analog: "Analog",
  digital_bus: "Digital bus",
  debug_test: "Debug / test",
  firmware: "Firmware",
  telemetry: "Telemetry",
  pcb_layout: "PCB layout",
  mechanical: "Mechanical",
  enclosure: "Enclosure",
  fmea_risk: "FMEA / risk",
  expert_feedback: "Expert feedback",
  traceability: "Traceability",
  revision_control: "Revision control",
  manufacturing: "Manufacturing",
  compliance_awareness: "Compliance awareness",
  scope_control: "Scope control",
  pilot_readiness: "Pilot readiness",
};

/** Which store section a rule category deep-links to. */
export const CATEGORY_SECTION: Record<RuleCategory, string> = {
  architecture: "blocks",
  power: "electrical",
  esp32_mcu: "firmware",
  rf_antenna: "pcbConstraints",
  sensors: "sensorQuality",
  soil_probe: "blocks",
  light_sensor: "blocks",
  temp_humidity: "blocks",
  analog: "pcbConstraints",
  digital_bus: "pinMap",
  debug_test: "testPoints",
  firmware: "firmware",
  telemetry: "telemetryContract",
  pcb_layout: "pcbConstraints",
  mechanical: "mechanical",
  enclosure: "mechanical",
  fmea_risk: "fmea",
  expert_feedback: "expertReview",
  traceability: "traceability",
  revision_control: "revisions",
  manufacturing: "pilotPack",
  compliance_awareness: "compliance",
  scope_control: "decisions",
  pilot_readiness: "pilotPack",
};
