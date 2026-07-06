import type { Tone } from "@/components/ui";
import type { NodeType } from "@/lib/graph";

/**
 * Artifact Impact Analysis — when a hardware change is proposed, identify the
 * upstream and downstream artifacts affected, using the Hardware Knowledge Graph.
 *
 * This is analysis only. It never auto-applies changes — it recommends updates,
 * flags stale artifacts, and can suggest a revision change request for the user
 * to confirm.
 */

export const IMPACT_DISCLAIMER =
  "Impact analysis is advisory only. It highlights likely affected artifacts from the captured relationships — it does not auto-apply changes and is not a guarantee of completeness.";

// ---------- enums ----------

export const SCENARIO_TYPES = [
  "remove_artifact",
  "add_artifact",
  "modify_artifact",
  "defer_artifact",
  "replace_component",
  "change_pin",
  "change_net",
  "change_power_model",
  "change_sensor_scope",
  "change_enclosure_constraint",
  "change_firmware_payload",
  "change_revision",
  "expert_feedback_action",
] as const;
export type ScenarioType = (typeof SCENARIO_TYPES)[number];

export const IMPACT_TARGET_STAGES = ["expert_review", "pcb_prep", "pcb_bringup", "greenhouse_test", "pilot_prep"] as const;
export type ImpactTargetStage = (typeof IMPACT_TARGET_STAGES)[number];

export const IMPACT_TYPES = [
  "must_update",
  "should_review",
  "may_be_stale",
  "must_remove",
  "must_add",
  "must_retest",
  "must_revalidate",
  "creates_rule_violation",
  "creates_scope_risk",
  "affects_pilot_readiness",
] as const;
export type ImpactType = (typeof IMPACT_TYPES)[number];

export const IMPACT_SEVERITIES = ["low", "medium", "high", "critical"] as const;
export type ImpactSeverity = (typeof IMPACT_SEVERITIES)[number];

export const RECOMMENDATIONS = ["safe_to_proceed", "proceed_with_updates", "needs_expert_review", "do_not_proceed"] as const;
export type Recommendation = (typeof RECOMMENDATIONS)[number];

export const STALE_ACTIONS = ["regenerate", "review", "archive", "no_action"] as const;
export type StaleRecommendedAction = (typeof STALE_ACTIONS)[number];

// ---------- entities ----------

export interface ImpactScenario {
  id: string;
  title: string;
  description: string;
  scenarioType: ScenarioType;
  sourceNodeIds: string[];
  proposedChangeSummary: string;
  targetStage: ImpactTargetStage;
  createdAt: string;
}

export interface AffectedArtifact {
  nodeId: string;
  artifactType: NodeType;
  title: string;
  impactType: ImpactType;
  severity: ImpactSeverity;
  reason: string;
  suggestedAction: string;
}

export interface StaleArtifact {
  id: string;
  artifactType: string;
  artifactId: string;
  title: string;
  generatedFromRevisionId: string;
  currentRevisionId: string;
  staleReason: string;
  recommendedAction: StaleRecommendedAction;
  severity: ImpactSeverity;
}

export interface RequiredAction {
  id: string;
  title: string;
  detail: string;
  section: string;
  severity: ImpactSeverity;
}

export interface RuleViolationRef {
  ruleCode: string;
  title: string;
  severity: string;
  message: string;
}

export interface RecommendedRevisionChange {
  title: string;
  description: string;
  changeType: string;
  reason: string;
  affectedIds: string[];
  requirementsAffected: string[];
  testsAffected: string[];
  verificationMethod: string;
}

export interface ImpactResult {
  id: string;
  scenarioId: string;
  severity: ImpactSeverity;
  summary: string;
  affectedArtifacts: AffectedArtifact[];
  affectedRequirements: AffectedArtifact[];
  affectedComponents: AffectedArtifact[];
  affectedNets: AffectedArtifact[];
  affectedPins: AffectedArtifact[];
  affectedFirmwareModules: AffectedArtifact[];
  affectedTelemetryFields: AffectedArtifact[];
  affectedPcbConstraints: AffectedArtifact[];
  affectedMechanicalConstraints: AffectedArtifact[];
  affectedTests: AffectedArtifact[];
  affectedQaChecks: AffectedArtifact[];
  affectedFmeaItems: AffectedArtifact[];
  affectedExpertFeedback: AffectedArtifact[];
  affectedRevisions: AffectedArtifact[];
  affectedExports: StaleArtifact[];
  staleArtifacts: StaleArtifact[];
  requiredActions: RequiredAction[];
  ruleViolations: RuleViolationRef[];
  recommendedRevisionChange: RecommendedRevisionChange;
  recommendation: Recommendation;
  rationale: string;
}

// ---------- labels + tones ----------

export const SCENARIO_TYPE_LABEL: Record<ScenarioType, string> = {
  remove_artifact: "Remove artifact",
  add_artifact: "Add artifact",
  modify_artifact: "Modify artifact",
  defer_artifact: "Defer artifact",
  replace_component: "Replace component",
  change_pin: "Change pin",
  change_net: "Change net",
  change_power_model: "Change power model",
  change_sensor_scope: "Change sensor scope",
  change_enclosure_constraint: "Change enclosure constraint",
  change_firmware_payload: "Change firmware/telemetry payload",
  change_revision: "Change revision",
  expert_feedback_action: "Expert feedback action",
};

export const TARGET_STAGE_LABEL: Record<ImpactTargetStage, string> = {
  expert_review: "Expert review",
  pcb_prep: "PCB prep",
  pcb_bringup: "PCB bring-up",
  greenhouse_test: "Greenhouse test",
  pilot_prep: "Pilot prep",
};

export const IMPACT_TYPE_LABEL: Record<ImpactType, string> = {
  must_update: "Must update",
  should_review: "Should review",
  may_be_stale: "May be stale",
  must_remove: "Must remove",
  must_add: "Must add",
  must_retest: "Must retest",
  must_revalidate: "Must revalidate",
  creates_rule_violation: "Creates rule violation",
  creates_scope_risk: "Creates scope risk",
  affects_pilot_readiness: "Affects pilot readiness",
};

export const SEVERITY_TONE: Record<ImpactSeverity, Tone> = {
  low: "slate",
  medium: "amber",
  high: "orange",
  critical: "red",
};

export const RECOMMENDATION_LABEL: Record<Recommendation, string> = {
  safe_to_proceed: "Safe to proceed",
  proceed_with_updates: "Proceed with updates",
  needs_expert_review: "Needs expert review",
  do_not_proceed: "Do not proceed",
};

export const RECOMMENDATION_TONE: Record<Recommendation, Tone> = {
  safe_to_proceed: "green",
  proceed_with_updates: "amber",
  needs_expert_review: "orange",
  do_not_proceed: "red",
};

export const STALE_ACTION_LABEL: Record<StaleRecommendedAction, string> = {
  regenerate: "Regenerate",
  review: "Review",
  archive: "Archive",
  no_action: "No action",
};

/** Store section each node type / artifact deep-links to. */
export const ARTIFACT_SECTION: Record<NodeType, string> = {
  requirement: "traceability",
  block: "blocks",
  component: "componentMapping",
  net: "connections",
  port: "pinMap",
  pin: "pinMap",
  power_rail: "electrical",
  connector: "blocks",
  firmware_module: "firmware",
  telemetry_field: "telemetryContract",
  pcb_constraint: "pcbConstraints",
  mechanical_constraint: "mechanical",
  sensor_quality_rule: "sensorQuality",
  test_case: "testPlan",
  qa_check: "pilotPack",
  fmea_item: "fmea",
  risk: "validation",
  expert_feedback: "expertReview",
  revision: "revisions",
  change: "revisions",
  electrical_assumption: "electrical",
  compliance_item: "compliance",
  pilot_artifact: "pilotPack",
  export_artifact: "export",
  decision: "decisions",
  unknown: "cockpit",
};
