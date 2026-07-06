import type { Tone } from "@/components/ui";

/**
 * Hardware Execution Cockpit — aggregate engineering-readiness model.
 *
 * Aggregates every hardware subsystem into one founder-facing view: revision
 * status, expert-review / PCB-prep / prototype-prep / pilot-prep readiness,
 * blockers, top risks, missing traceability, FMEA status and recommended next
 * hardware actions.
 *
 * WORDING RULE: this app never claims a design is "manufacturing ready". We only
 * speak of EXPERT-REVIEW ready, PCB-PREP ready, PROTOTYPE-PREP ready and
 * PILOT-PREP draft ready. Nothing here is a certification or a sign-off.
 */

export const COCKPIT_DISCLAIMER =
  "Engineering-readiness estimate for planning only. This is NOT manufacturing-ready, NOT certified, and NOT a substitute for qualified expert review, testing, or compliance advice.";

export const READINESS_CATEGORY_IDS = [
  "architecture",
  "validation_rules",
  "traceability",
  "revision_control",
  "expert_feedback",
  "component_mapping",
  "eda_export",
  "pcb_constraints",
  "electrical_budget",
  "mechanical_enclosure",
  "sensor_quality",
  "firmware",
  "telemetry_contract",
  "test_plan",
  "fmea",
  "bringup",
  "pilot_pack",
  "compliance_precheck",
  "overall_expert_review_readiness",
  "overall_pcb_prep_readiness",
  "overall_prototype_readiness",
  "overall_pilot_prep_readiness",
] as const;
export type ReadinessCategoryId = (typeof READINESS_CATEGORY_IDS)[number];

export const OVERALL_CATEGORY_IDS: ReadinessCategoryId[] = [
  "overall_expert_review_readiness",
  "overall_pcb_prep_readiness",
  "overall_prototype_readiness",
  "overall_pilot_prep_readiness",
];

export type EngineeringReadinessStatus =
  | "not_started"
  | "weak"
  | "developing"
  | "review_ready"
  | "blocked"
  | "not_applicable";

export interface EngineeringReadinessCategory {
  id: ReadinessCategoryId;
  title: string;
  score: number; // 0..100
  status: EngineeringReadinessStatus;
  blockers: string[];
  warnings: string[];
  nextActions: string[];
  linkedSection: string;
  explanation: string;
}

export type BlockerSeverity = "critical" | "high" | "medium";

export interface EngineeringBlocker {
  id: string;
  title: string;
  message: string;
  section: string;
  category: ReadinessCategoryId;
  severity: BlockerSeverity;
  recommendation: string;
}

export type ActionStage =
  | "now"
  | "before_expert_review"
  | "before_pcb"
  | "before_bringup"
  | "before_greenhouse_test"
  | "before_pilot";

export type ActionPriority = "high" | "medium" | "low";

export interface NextHardwareAction {
  id: string;
  title: string;
  whyItMatters: string;
  section: string;
  priority: ActionPriority;
  estimatedStage: ActionStage;
  relatedBlockers: string[];
  suggestedOutput: string;
}

export interface CockpitTopRisk {
  id: string;
  title: string;
  severity: string;
  source: string;
}

export interface RevisionStatusView {
  hasRevision: boolean;
  revisionCode: string;
  name: string;
  status: string;
  hasSnapshot: boolean;
  hasReleaseNotes: boolean;
  openChanges: number;
  unverifiedChanges: number;
}

export interface EngineeringCockpit {
  categories: EngineeringReadinessCategory[];
  byId: Record<ReadinessCategoryId, EngineeringReadinessCategory>;
  overallExpertReview: EngineeringReadinessCategory;
  overallPcbPrep: EngineeringReadinessCategory;
  overallPrototype: EngineeringReadinessCategory;
  overallPilotPrep: EngineeringReadinessCategory;
  blockers: EngineeringBlocker[];
  nextActions: NextHardwareAction[];
  topRisks: CockpitTopRisk[];
  revision: RevisionStatusView;
}

// ---------- labels ----------

export const CATEGORY_TITLE: Record<ReadinessCategoryId, string> = {
  architecture: "Architecture",
  validation_rules: "Validation Rules",
  traceability: "Requirements Traceability",
  revision_control: "Revision Control",
  expert_feedback: "Expert Feedback",
  component_mapping: "Component Mapping",
  eda_export: "EDA Export",
  pcb_constraints: "PCB Layout Constraints",
  electrical_budget: "Electrical Budget",
  mechanical_enclosure: "Mechanical / Enclosure",
  sensor_quality: "Sensor Quality",
  firmware: "Firmware Skeleton",
  telemetry_contract: "Telemetry Contract",
  test_plan: "Prototype Test Plan",
  fmea: "Hardware FMEA",
  bringup: "Hardware Bring-Up",
  pilot_pack: "Pilot Pack",
  compliance_precheck: "Compliance Pre-Check",
  overall_expert_review_readiness: "Overall Expert-Review Readiness",
  overall_pcb_prep_readiness: "Overall PCB-Prep Readiness",
  overall_prototype_readiness: "Overall Prototype-Prep Readiness",
  overall_pilot_prep_readiness: "Overall Pilot-Prep Readiness",
};

/** Store section id each category deep-links to. */
export const CATEGORY_SECTION: Record<ReadinessCategoryId, string> = {
  architecture: "architecture",
  validation_rules: "validation",
  traceability: "traceability",
  revision_control: "revisions",
  expert_feedback: "expertReview",
  component_mapping: "componentMapping",
  eda_export: "eda",
  pcb_constraints: "pcbConstraints",
  electrical_budget: "electrical",
  mechanical_enclosure: "mechanical",
  sensor_quality: "sensorQuality",
  firmware: "firmware",
  telemetry_contract: "telemetryContract",
  test_plan: "testPlan",
  fmea: "fmea",
  bringup: "bringup",
  pilot_pack: "pilotPack",
  compliance_precheck: "compliance",
  overall_expert_review_readiness: "reviewPack",
  overall_pcb_prep_readiness: "pcbConstraints",
  overall_prototype_readiness: "testPlan",
  overall_pilot_prep_readiness: "pilotPack",
};

export const STATUS_LABEL: Record<EngineeringReadinessStatus, string> = {
  not_started: "Not started",
  weak: "Weak",
  developing: "Developing",
  review_ready: "Review ready",
  blocked: "Blocked",
  not_applicable: "N/A",
};

export const STATUS_TONE: Record<EngineeringReadinessStatus, Tone> = {
  not_started: "slate",
  weak: "orange",
  developing: "amber",
  review_ready: "green",
  blocked: "red",
  not_applicable: "slate",
};

export const STAGE_LABEL: Record<ActionStage, string> = {
  now: "Now",
  before_expert_review: "Before expert review",
  before_pcb: "Before PCB",
  before_bringup: "Before bring-up",
  before_greenhouse_test: "Before greenhouse test",
  before_pilot: "Before pilot",
};

export const STAGE_ORDER: Record<ActionStage, number> = {
  now: 0,
  before_expert_review: 1,
  before_pcb: 2,
  before_bringup: 3,
  before_greenhouse_test: 4,
  before_pilot: 5,
};

export const PRIORITY_TONE: Record<ActionPriority, Tone> = {
  high: "red",
  medium: "amber",
  low: "slate",
};

export const BLOCKER_SEVERITY_TONE: Record<BlockerSeverity, Tone> = {
  critical: "red",
  high: "orange",
  medium: "amber",
};

/** Map a 0..100 score + blocker set to a readiness status. */
export function statusFromScore(score: number, blockers: string[], started = true): EngineeringReadinessStatus {
  if (blockers.length > 0) return "blocked";
  if (!started) return "not_started";
  if (score >= 75) return "review_ready";
  if (score >= 45) return "developing";
  if (score >= 20) return "weak";
  return "not_started";
}
