import type { ValidationSeverity } from "@/types/schema";

/**
 * Hardware Requirements Traceability Matrix — data model.
 *
 * An engineering control layer that links every Bloomii hardware requirement to
 * the architecture blocks, components, nets, firmware modules, telemetry fields,
 * PCB constraints, tests, QA checks, risks and pilot artifacts that implement,
 * verify or constrain it.
 *
 * This is NOT a customer-validation tool and NOT a business-strategy tool. It is
 * an engineering traceability layer. Nothing here asserts certification or
 * manufacturing readiness.
 */

export const TRACEABILITY_DISCLAIMER =
  "Engineering traceability matrix — architecture / expert-review draft. It records where requirements are implemented and tested; it does NOT assert certification or manufacturing readiness. A qualified engineer must review the design before manufacture.";

// ---------- enums ----------

export const REQUIREMENT_PRIORITIES = ["must", "should", "could", "future"] as const;
export type RequirementPriority = (typeof REQUIREMENT_PRIORITIES)[number];

export const REQUIREMENT_STATUSES = [
  "draft",
  "active",
  "changed",
  "deprecated",
  "satisfied",
  "partially_satisfied",
  "unsatisfied",
] as const;
export type RequirementStatus = (typeof REQUIREMENT_STATUSES)[number];

export const REQUIREMENT_CATEGORIES = [
  "power",
  "compute_connectivity",
  "sensing_temperature_humidity",
  "sensing_soil",
  "sensing_light",
  "user_interaction",
  "debug_test",
  "telemetry",
  "enclosure_environment",
  "mechanical",
  "manufacturing",
  "compliance_future",
  "safety",
  "scope_exclusion",
  "firmware_support",
  "pilot_readiness",
] as const;
export type RequirementCategory = (typeof REQUIREMENT_CATEGORIES)[number];

export const TRACE_TARGET_TYPES = [
  "block",
  "component",
  "net",
  "pin",
  "firmware_module",
  "telemetry_field",
  "pcb_constraint",
  "test_case",
  "qa_check",
  "risk",
  "fmea_item",
  "decision",
  "expert_feedback",
  "revision",
  "export_artifact",
] as const;
export type TraceTargetType = (typeof TRACE_TARGET_TYPES)[number];

export const RELATIONSHIP_TYPES = [
  "implements",
  "verifies",
  "constrains",
  "depends_on",
  "mitigates",
  "affected_by",
  "excludes",
  "documents",
] as const;
export type RelationshipType = (typeof RELATIONSHIP_TYPES)[number];

export const LINK_CONFIDENCES = ["low", "medium", "high", "verified"] as const;
export type LinkConfidence = (typeof LINK_CONFIDENCES)[number];

export type GapSeverity = ValidationSeverity; // info | warning | error | critical

export const GAP_TYPES = [
  "no_implementation",
  "no_test",
  "no_acceptance_criteria",
  "no_risk_link",
  "no_component_mapping",
  "no_firmware_support",
  "no_telemetry_field",
  "no_pcb_constraint",
  "orphan_block",
  "orphan_test",
  "conflicting_status",
  "excluded_feature_present",
] as const;
export type GapType = (typeof GAP_TYPES)[number];

// ---------- entities ----------

export interface HardwareRequirement {
  id: string;
  requirementCode: string;
  title: string;
  description: string;
  category: RequirementCategory;
  priority: RequirementPriority;
  status: RequirementStatus;
  source: string;
  rationale: string;
  acceptanceCriteria: string[];
  relatedBlockIds: string[];
  relatedComponentIds: string[];
  relatedNetIds: string[];
  relatedPinMapIds: string[];
  relatedFirmwareModuleIds: string[];
  relatedTelemetryFieldIds: string[];
  relatedPcbConstraintIds: string[];
  relatedTestCaseIds: string[];
  relatedQaCheckIds: string[];
  relatedRiskIds: string[];
  relatedFmeaItemIds: string[];
  relatedDecisionIds: string[];
  relatedExpertFeedbackIds: string[];
  relatedRevisionIds: string[];
  openQuestions: string[];
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface TraceabilityLink {
  id: string;
  requirementId: string;
  targetType: TraceTargetType;
  targetId: string;
  relationship: RelationshipType;
  confidence: LinkConfidence;
  notes: string;
}

export interface TraceabilityGap {
  id: string;
  severity: GapSeverity;
  requirementId: string;
  gapType: GapType;
  title: string;
  description: string;
  recommendation: string;
}

// ---------- coverage ----------

export type ImplementationCoverage = "none" | "partial" | "good" | "verified";
export type TestCoverage = "none" | "partial" | "good" | "passed";
export type RiskCoverage = "none" | "partial" | "good";
export type ArtifactCoverage = "none" | "partial" | "good";

export interface RequirementCoverage {
  requirementId: string;
  implementationCoverage: ImplementationCoverage;
  testCoverage: TestCoverage;
  riskCoverage: RiskCoverage;
  artifactCoverage: ArtifactCoverage;
  overallCoverageScore: number; // 0..100
  explanation: string[];
  /** True for scope-exclusion requirements (implementation is "absence", not a block). */
  isExclusion: boolean;
  /** Exclusion requirements: whether the excluded feature is confirmed absent. */
  exclusionVerified: boolean;
}

// ---------- link/target metadata ----------

export interface FirmwareModuleDescriptor {
  id: string;
  label: string;
}

/** Logical firmware skeleton modules (PlatformIO files) traceability can link to. */
export const FIRMWARE_MODULES: FirmwareModuleDescriptor[] = [
  { id: "fw_main", label: "main.cpp (scheduler)" },
  { id: "fw_config", label: "config.h" },
  { id: "fw_pins", label: "pins.h" },
  { id: "fw_sensors_temp_humidity", label: "sensors_temp_humidity.cpp" },
  { id: "fw_sensors_light", label: "sensors_light.cpp" },
  { id: "fw_sensors_soil", label: "sensors_soil.cpp" },
  { id: "fw_wifi_manager", label: "wifi_manager.cpp" },
  { id: "fw_telemetry_client", label: "telemetry_client.cpp" },
  { id: "fw_status_led", label: "status_led.cpp" },
  { id: "fw_button_handler", label: "button_handler.cpp" },
  { id: "fw_device_status", label: "device_status.cpp" },
];

// ---------- label maps ----------

export const CATEGORY_LABEL: Record<RequirementCategory, string> = {
  power: "Power",
  compute_connectivity: "Compute / Connectivity",
  sensing_temperature_humidity: "Sensing — Temp / Humidity",
  sensing_soil: "Sensing — Soil",
  sensing_light: "Sensing — Light",
  user_interaction: "User Interaction",
  debug_test: "Debug / Test",
  telemetry: "Telemetry",
  enclosure_environment: "Enclosure / Environment",
  mechanical: "Mechanical",
  manufacturing: "Manufacturing",
  compliance_future: "Compliance (future)",
  safety: "Safety",
  scope_exclusion: "Scope Exclusion",
  firmware_support: "Firmware Support",
  pilot_readiness: "Pilot Readiness",
};

export const STATUS_LABEL: Record<RequirementStatus, string> = {
  draft: "Draft",
  active: "Active",
  changed: "Changed",
  deprecated: "Deprecated",
  satisfied: "Satisfied",
  partially_satisfied: "Partially satisfied",
  unsatisfied: "Unsatisfied",
};

export const PRIORITY_LABEL: Record<RequirementPriority, string> = {
  must: "Must",
  should: "Should",
  could: "Could",
  future: "Future",
};

export const RELATIONSHIP_LABEL: Record<RelationshipType, string> = {
  implements: "implements",
  verifies: "verifies",
  constrains: "constrains",
  depends_on: "depends on",
  mitigates: "mitigates",
  affected_by: "affected by",
  excludes: "excludes",
  documents: "documents",
};

export const TARGET_TYPE_LABEL: Record<TraceTargetType, string> = {
  block: "Block",
  component: "Component",
  net: "Net",
  pin: "Pin",
  firmware_module: "Firmware module",
  telemetry_field: "Telemetry field",
  pcb_constraint: "PCB constraint",
  test_case: "Test case",
  qa_check: "QA check",
  risk: "Risk",
  fmea_item: "FMEA item",
  decision: "Decision",
  expert_feedback: "Expert feedback",
  revision: "Revision",
  export_artifact: "Export artifact",
};

export const COVERAGE_LABEL: Record<string, string> = {
  none: "None",
  partial: "Partial",
  good: "Good",
  verified: "Verified",
  passed: "Passed",
};
