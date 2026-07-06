import type {
  Block,
  Component,
  Decision,
  Net,
  PinMapItem,
  PowerRail,
  Project,
  Risk,
  TestPoint,
  ValidationResult,
} from "@/types/schema";
import type { PcbConstraint } from "@/lib/pcb";
import type { FirmwareConfig } from "@/lib/firmware";
import type { TelemetryContract } from "@/lib/telemetry";
import type { HardwareRequirement } from "@/lib/traceability";
import type { TestPlanSummary } from "@/lib/testing";

/**
 * Hardware Revision Manager + Change Control — data model.
 *
 * Tracks hardware revisions, design changes, rationale, impacted artifacts and
 * release readiness as Bloomii moves from module prototype → first schematic →
 * expert review → PCB Rev 0.1 → greenhouse test → pilot candidate hardware.
 *
 * Hardware-only. Local-first. Revision status is deliberately conservative and
 * never asserts certification or manufacturing readiness.
 */

export const REVISION_DISCLAIMER =
  "Hardware revision + change-control record. Architecture / expert-review drafts only — revision status is conservative and never asserts certification or manufacturing readiness. A qualified engineer must review before manufacture.";

// ---------- enums ----------

export const REVISION_TYPES = [
  "module_prototype",
  "schematic_draft",
  "expert_review_update",
  "pcb_revision",
  "bringup_revision",
  "greenhouse_test_revision",
  "pilot_candidate",
  "archived",
] as const;
export type RevisionType = (typeof REVISION_TYPES)[number];

export const REVISION_STATUSES = [
  "draft",
  "in_review",
  "approved_for_expert_review",
  "approved_for_pcb_quote",
  "manufactured",
  "bringup_in_progress",
  "greenhouse_testing",
  "pilot_candidate",
  "deprecated",
  "blocked",
] as const;
export type RevisionStatus = (typeof REVISION_STATUSES)[number];

export const CHANGE_TYPES = [
  "added",
  "removed",
  "modified",
  "deferred",
  "excluded",
  "renamed",
  "component_changed",
  "footprint_changed",
  "pin_changed",
  "net_changed",
  "constraint_changed",
  "firmware_changed",
  "telemetry_changed",
  "test_changed",
  "risk_mitigation",
  "expert_feedback_response",
] as const;
export type ChangeType = (typeof CHANGE_TYPES)[number];

export const CHANGE_REASONS = [
  "expert_feedback",
  "risk_reduction",
  "test_failure",
  "scope_control",
  "component_availability",
  "cost_reduction",
  "manufacturability",
  "enclosure_constraint",
  "firmware_constraint",
  "compliance_concern",
  "founder_decision",
  "unknown",
] as const;
export type ChangeReason = (typeof CHANGE_REASONS)[number];

export const AFFECTED_ARTIFACT_TYPES = [
  "block",
  "net",
  "component",
  "bom",
  "footprint",
  "pin_map",
  "pcb_constraint",
  "firmware",
  "telemetry",
  "test_plan",
  "pilot_pack",
  "requirement",
  "risk",
  "fmea",
] as const;
export type AffectedArtifactType = (typeof AFFECTED_ARTIFACT_TYPES)[number];

export const CHANGE_STATUSES = [
  "proposed",
  "accepted",
  "implemented",
  "verified",
  "rejected",
  "deferred",
] as const;
export type ChangeStatus = (typeof CHANGE_STATUSES)[number];

export const VERIFICATION_STATUSES = [
  "not_verified",
  "reviewed",
  "tested",
  "passed",
  "failed",
  "not_required",
] as const;
export type VerificationStatus = (typeof VERIFICATION_STATUSES)[number];

// ---------- FMEA (forward-compat placeholder; no standalone FMEA module yet) ----------

export interface RevisionFmeaItem {
  id: string;
  title: string;
  failureMode: string;
  severity: "low" | "medium" | "high" | "critical";
  mitigation: string;
  mitigated: boolean;
}

// ---------- snapshot ----------

export interface RevisionProjectSummary {
  projectName: string;
  revision: string;
  lifecycleStage: string;
  blockCount: number;
  activeBlockCount: number;
  excludedBlockCount: number;
  netCount: number;
  bomCount: number;
  hardExclusions: string[];
}

export interface RevisionPilotSummary {
  readinessTotal: number;
  canBenchRun: boolean;
  canPilot: boolean;
  stopGates: number;
}

export interface RevisionSnapshot {
  projectSummary: RevisionProjectSummary;
  blocks: Block[];
  nets: Net[];
  components: Component[];
  powerRails: PowerRail[];
  connectors: string[];
  pinMap: PinMapItem[];
  testPoints: TestPoint[];
  bom: Component[];
  pcbConstraints: PcbConstraint[];
  firmwareConfig: FirmwareConfig;
  telemetryContract: TelemetryContract;
  testPlanSummary: TestPlanSummary;
  pilotPackSummary: RevisionPilotSummary;
  validationResults: ValidationResult[];
  requirements: HardwareRequirement[];
  risks: Risk[];
  fmeaItems: RevisionFmeaItem[];
  decisions: Decision[];
}

// ---------- change ----------

export interface HardwareChange {
  id: string;
  changeCode: string;
  title: string;
  description: string;
  changeType: ChangeType;
  reason: ChangeReason;
  affectedArtifactTypes: AffectedArtifactType[];
  affectedIds: string[];
  beforeSummary: string;
  afterSummary: string;
  riskReduced: string;
  riskIntroduced: string;
  requirementsAffected: string[];
  testsAffected: string[];
  expertFeedbackIds: string[];
  status: ChangeStatus;
  verificationMethod: string;
  verificationStatus: VerificationStatus;
  notes: string;
  createdAt: string;
  updatedAt: string;
  /** Owning revision (so changes can live in a flat store). */
  revisionId: string;
  /** True when the diff engine flags this as a critical change. */
  critical?: boolean;
}

// ---------- revision ----------

export interface HardwareRevision {
  id: string;
  revisionCode: string;
  name: string;
  description: string;
  revisionType: RevisionType;
  status: RevisionStatus;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  parentRevisionId: string | null;
  snapshot: RevisionSnapshot | null;
  changeIds: string[];
  linkedExpertFeedbackIds: string[];
  linkedRiskIds: string[];
  linkedFmeaItemIds: string[];
  linkedTestCaseIds: string[];
  linkedRequirementIds: string[];
  linkedDecisionIds: string[];
  releaseNotes: string;
  knownIssues: string[];
  approvalNotes: string;
  manufacturingNotes: string;
}

// ---------- readiness gate results ----------

export interface ReadinessCheckItem {
  id: string;
  label: string;
  passed: boolean;
  detail: string;
}

export interface ReadinessGateResult {
  gate: RevisionStatus;
  label: string;
  canApprove: boolean;
  items: ReadinessCheckItem[];
}

// ---------- diff ----------

export type DiffKind = "added" | "removed" | "modified" | "deferred" | "excluded" | "renamed";

export interface DiffEntry {
  id: string;
  artifactType: AffectedArtifactType;
  kind: DiffKind;
  targetId: string;
  label: string;
  before: string;
  after: string;
}

export interface ImpactWarning {
  id: string;
  severity: "info" | "warning" | "error" | "critical";
  title: string;
  description: string;
  affects: string[]; // e.g. ["firmware","test_plan"]
}

export interface RevisionDiff {
  fromRevisionId: string;
  toRevisionId: string;
  fromCode: string;
  toCode: string;
  added: DiffEntry[];
  removed: DiffEntry[];
  modified: DiffEntry[];
  deferred: DiffEntry[];
  excluded: DiffEntry[];
  impactWarnings: ImpactWarning[];
  criticalChanges: ImpactWarning[];
  affectsTests: boolean;
  affectsFirmware: boolean;
  affectsManufacturing: boolean;
  affectsPilotReadiness: boolean;
}

// ---------- label maps ----------

export const REVISION_TYPE_LABEL: Record<RevisionType, string> = {
  module_prototype: "Module prototype",
  schematic_draft: "Schematic draft",
  expert_review_update: "Expert review update",
  pcb_revision: "PCB revision",
  bringup_revision: "Bring-up revision",
  greenhouse_test_revision: "Greenhouse test revision",
  pilot_candidate: "Pilot candidate",
  archived: "Archived",
};

export const REVISION_STATUS_LABEL: Record<RevisionStatus, string> = {
  draft: "Draft",
  in_review: "In review",
  approved_for_expert_review: "Approved for expert review",
  approved_for_pcb_quote: "Approved for PCB quote",
  manufactured: "Manufactured",
  bringup_in_progress: "Bring-up in progress",
  greenhouse_testing: "Greenhouse testing",
  pilot_candidate: "Pilot candidate",
  deprecated: "Deprecated",
  blocked: "Blocked",
};

export const CHANGE_TYPE_LABEL: Record<ChangeType, string> = {
  added: "Added",
  removed: "Removed",
  modified: "Modified",
  deferred: "Deferred",
  excluded: "Excluded",
  renamed: "Renamed",
  component_changed: "Component changed",
  footprint_changed: "Footprint changed",
  pin_changed: "Pin changed",
  net_changed: "Net changed",
  constraint_changed: "Constraint changed",
  firmware_changed: "Firmware changed",
  telemetry_changed: "Telemetry changed",
  test_changed: "Test changed",
  risk_mitigation: "Risk mitigation",
  expert_feedback_response: "Expert feedback response",
};

export const CHANGE_REASON_LABEL: Record<ChangeReason, string> = {
  expert_feedback: "Expert feedback",
  risk_reduction: "Risk reduction",
  test_failure: "Test failure",
  scope_control: "Scope control",
  component_availability: "Component availability",
  cost_reduction: "Cost reduction",
  manufacturability: "Manufacturability",
  enclosure_constraint: "Enclosure constraint",
  firmware_constraint: "Firmware constraint",
  compliance_concern: "Compliance concern",
  founder_decision: "Founder decision",
  unknown: "Unknown",
};

export const CHANGE_STATUS_LABEL: Record<ChangeStatus, string> = {
  proposed: "Proposed",
  accepted: "Accepted",
  implemented: "Implemented",
  verified: "Verified",
  rejected: "Rejected",
  deferred: "Deferred",
};

export const VERIFICATION_STATUS_LABEL: Record<VerificationStatus, string> = {
  not_verified: "Not verified",
  reviewed: "Reviewed",
  tested: "Tested",
  passed: "Passed",
  failed: "Failed",
  not_required: "Not required",
};

export const ARTIFACT_TYPE_LABEL: Record<AffectedArtifactType, string> = {
  block: "Block",
  net: "Net",
  component: "Component",
  bom: "BOM",
  footprint: "Footprint",
  pin_map: "Pin map",
  pcb_constraint: "PCB constraint",
  firmware: "Firmware",
  telemetry: "Telemetry",
  test_plan: "Test plan",
  pilot_pack: "Pilot pack",
  requirement: "Requirement",
  risk: "Risk",
  fmea: "FMEA",
};

/** Which revision statuses represent a hard stop / warning marker in the timeline. */
export const STOP_STATUSES: RevisionStatus[] = ["deprecated", "blocked"];

/** Re-export of the project shape for engine convenience. */
export type { Project };
