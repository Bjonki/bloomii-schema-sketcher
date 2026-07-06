/**
 * Expert Review Feedback Loop — data model.
 *
 * Lets the founder import, classify, link, track and resolve feedback from
 * electronics/PCB/firmware/industrial-design/manufacturing/compliance experts,
 * and convert it into tracked action items, change requests, risks, PCB
 * constraints, tests and a response-to-review document.
 *
 * Hardware-only. Local-first. Deterministic. Nothing here claims that expert
 * feedback has been automatically resolved — the founder must confirm every
 * action before the project is modified.
 */

export const EXPERT_REVIEW_DISCLAIMER =
  "Expert review tracking record. Feedback is captured, classified and linked here for the founder to act on — it is NOT automatically resolved, and creating an action never claims the underlying issue is fixed. A qualified engineer must confirm each change.";

// ---------- enums ----------

export const REVIEWER_ROLES = [
  "electronics_engineer",
  "pcb_designer",
  "firmware_engineer",
  "industrial_designer",
  "manufacturing_advisor",
  "compliance_advisor",
  "hardware_generalist",
  "unknown",
] as const;
export type ReviewerRole = (typeof REVIEWER_ROLES)[number];

export const SESSION_STATUSES = [
  "imported",
  "triaged",
  "actions_created",
  "in_progress",
  "resolved",
  "archived",
] as const;
export type SessionStatus = (typeof SESSION_STATUSES)[number];

export const REVIEWED_ARTIFACT_TYPES = [
  "hardware_brief",
  "schematic_sketch",
  "schematic_draft",
  "pcb_layout",
  "bom",
  "component_mapping",
  "firmware_skeleton",
  "telemetry_contract",
  "test_plan",
  "pilot_pack",
  "enclosure_notes",
  "other",
] as const;
export type ReviewedArtifactType = (typeof REVIEWED_ARTIFACT_TYPES)[number];

export const FEEDBACK_CATEGORIES = [
  "power",
  "esp32_mcu",
  "rf_antenna",
  "sensor_temp_humidity",
  "sensor_soil",
  "sensor_light",
  "connector",
  "enclosure",
  "firmware",
  "telemetry",
  "debug_test",
  "bom_component",
  "pcb_layout",
  "manufacturability",
  "compliance",
  "scope",
  "safety",
  "documentation",
  "unknown",
] as const;
export type FeedbackCategory = (typeof FEEDBACK_CATEGORIES)[number];

export const FEEDBACK_SEVERITIES = ["info", "suggestion", "warning", "major", "critical"] as const;
export type FeedbackSeverity = (typeof FEEDBACK_SEVERITIES)[number];

export const FEEDBACK_TYPES = [
  "issue",
  "risk",
  "recommendation",
  "question",
  "required_change",
  "optional_improvement",
  "defer_suggestion",
  "removal_suggestion",
  "test_recommendation",
  "documentation_note",
] as const;
export type FeedbackType = (typeof FEEDBACK_TYPES)[number];

export const FEEDBACK_STATUSES = [
  "new",
  "triaged",
  "accepted",
  "rejected",
  "deferred",
  "implemented",
  "verified",
  "needs_clarification",
] as const;
export type FeedbackStatus = (typeof FEEDBACK_STATUSES)[number];

export const ACTION_TYPES = [
  "update_schematic",
  "update_component",
  "update_footprint",
  "update_pin_map",
  "update_pcb_constraint",
  "update_firmware",
  "update_telemetry",
  "add_test",
  "update_fmea",
  "update_requirement",
  "defer_feature",
  "remove_feature",
  "ask_followup",
  "document_risk",
  "no_action",
] as const;
export type ActionType = (typeof ACTION_TYPES)[number];

export const ACTION_PRIORITIES = ["low", "medium", "high", "critical"] as const;
export type ActionPriority = (typeof ACTION_PRIORITIES)[number];

export const ACTION_STATUSES = ["open", "in_progress", "done", "rejected", "deferred"] as const;
export type ActionStatus = (typeof ACTION_STATUSES)[number];

export const DUE_STAGES = [
  "before_expert_review",
  "before_pcb_layout",
  "before_pcb_manufacture",
  "before_bringup",
  "before_greenhouse_test",
  "before_pilot",
  "future",
] as const;
export type DueStage = (typeof DUE_STAGES)[number];

export const VERIFICATION_STATUSES = ["not_verified", "reviewed", "tested", "passed", "failed", "not_required"] as const;
export type VerificationStatus = (typeof VERIFICATION_STATUSES)[number];

// ---------- entities ----------

export interface ReviewedArtifact {
  id: string;
  type: ReviewedArtifactType;
  name: string;
  revision: string;
  fileReference: string;
  notes: string;
}

export interface ExpertReviewSession {
  id: string;
  reviewCode: string;
  title: string;
  reviewerName: string;
  reviewerRole: ReviewerRole;
  organization: string;
  date: string;
  revisionId: string;
  reviewedArtifacts: ReviewedArtifact[];
  summary: string;
  feedbackItemIds: string[];
  status: SessionStatus;
  notes: string;
}

export interface ExpertFeedbackItem {
  id: string;
  feedbackCode: string;
  sessionId: string;
  rawText: string;
  title: string;
  summary: string;
  category: FeedbackCategory;
  severity: FeedbackSeverity;
  feedbackType: FeedbackType;
  status: FeedbackStatus;
  relatedBlockIds: string[];
  relatedComponentIds: string[];
  relatedNetIds: string[];
  relatedRequirementIds: string[];
  relatedPcbConstraintIds: string[];
  relatedFirmwareModuleIds: string[];
  relatedTelemetryFieldIds: string[];
  relatedTestCaseIds: string[];
  relatedRiskIds: string[];
  relatedFmeaItemIds: string[];
  relatedRevisionIds: string[];
  proposedActionIds: string[];
  founderDecision: string;
  resolutionNotes: string;
  verificationMethod: string;
  verificationStatus: VerificationStatus;
  createdAt: string;
  updatedAt: string;
}

export interface ExpertAction {
  id: string;
  actionCode: string;
  feedbackItemId: string;
  title: string;
  description: string;
  actionType: ActionType;
  priority: ActionPriority;
  owner: string;
  targetRevisionId: string;
  status: ActionStatus;
  linkedChangeId: string;
  dueStage: DueStage;
  notes: string;
}

// ---------- label maps ----------

export const REVIEWER_ROLE_LABEL: Record<ReviewerRole, string> = {
  electronics_engineer: "Electronics engineer",
  pcb_designer: "PCB designer",
  firmware_engineer: "Firmware engineer",
  industrial_designer: "Industrial designer",
  manufacturing_advisor: "Manufacturing advisor",
  compliance_advisor: "Compliance advisor",
  hardware_generalist: "Hardware generalist",
  unknown: "Unknown",
};

export const SESSION_STATUS_LABEL: Record<SessionStatus, string> = {
  imported: "Imported",
  triaged: "Triaged",
  actions_created: "Actions created",
  in_progress: "In progress",
  resolved: "Resolved",
  archived: "Archived",
};

export const CATEGORY_LABEL: Record<FeedbackCategory, string> = {
  power: "Power",
  esp32_mcu: "ESP32 / MCU",
  rf_antenna: "RF / Antenna",
  sensor_temp_humidity: "Sensor — Temp / Humidity",
  sensor_soil: "Sensor — Soil",
  sensor_light: "Sensor — Light",
  connector: "Connector",
  enclosure: "Enclosure",
  firmware: "Firmware",
  telemetry: "Telemetry",
  debug_test: "Debug / Test",
  bom_component: "BOM / Component",
  pcb_layout: "PCB layout",
  manufacturability: "Manufacturability",
  compliance: "Compliance",
  scope: "Scope",
  safety: "Safety",
  documentation: "Documentation",
  unknown: "Unknown",
};

export const SEVERITY_LABEL: Record<FeedbackSeverity, string> = {
  info: "Info",
  suggestion: "Suggestion",
  warning: "Warning",
  major: "Major",
  critical: "Critical",
};

export const FEEDBACK_TYPE_LABEL: Record<FeedbackType, string> = {
  issue: "Issue",
  risk: "Risk",
  recommendation: "Recommendation",
  question: "Question",
  required_change: "Required change",
  optional_improvement: "Optional improvement",
  defer_suggestion: "Defer suggestion",
  removal_suggestion: "Removal suggestion",
  test_recommendation: "Test recommendation",
  documentation_note: "Documentation note",
};

export const FEEDBACK_STATUS_LABEL: Record<FeedbackStatus, string> = {
  new: "New",
  triaged: "Triaged",
  accepted: "Accepted",
  rejected: "Rejected",
  deferred: "Deferred",
  implemented: "Implemented",
  verified: "Verified",
  needs_clarification: "Needs clarification",
};

export const ACTION_TYPE_LABEL: Record<ActionType, string> = {
  update_schematic: "Update schematic",
  update_component: "Update component",
  update_footprint: "Update footprint",
  update_pin_map: "Update pin map",
  update_pcb_constraint: "Update PCB constraint",
  update_firmware: "Update firmware",
  update_telemetry: "Update telemetry",
  add_test: "Add test",
  update_fmea: "Update FMEA",
  update_requirement: "Update requirement",
  defer_feature: "Defer feature",
  remove_feature: "Remove feature",
  ask_followup: "Ask follow-up",
  document_risk: "Document risk",
  no_action: "No action",
};

export const ACTION_PRIORITY_LABEL: Record<ActionPriority, string> = {
  low: "Low",
  medium: "Medium",
  high: "High",
  critical: "Critical",
};

export const ACTION_STATUS_LABEL: Record<ActionStatus, string> = {
  open: "Open",
  in_progress: "In progress",
  done: "Done",
  rejected: "Rejected",
  deferred: "Deferred",
};

export const DUE_STAGE_LABEL: Record<DueStage, string> = {
  before_expert_review: "Before expert review",
  before_pcb_layout: "Before PCB layout",
  before_pcb_manufacture: "Before PCB manufacture",
  before_bringup: "Before bring-up",
  before_greenhouse_test: "Before greenhouse test",
  before_pilot: "Before pilot",
  future: "Future",
};

export const REVIEWED_ARTIFACT_TYPE_LABEL: Record<ReviewedArtifactType, string> = {
  hardware_brief: "Hardware brief",
  schematic_sketch: "Schematic sketch",
  schematic_draft: "Schematic draft",
  pcb_layout: "PCB layout",
  bom: "BOM",
  component_mapping: "Component mapping",
  firmware_skeleton: "Firmware skeleton",
  telemetry_contract: "Telemetry contract",
  test_plan: "Test plan",
  pilot_pack: "Pilot pack",
  enclosure_notes: "Enclosure notes",
  other: "Other",
};

/** Board columns for the feedback kanban. */
export const BOARD_COLUMNS: { status: FeedbackStatus; label: string }[] = [
  { status: "new", label: "New" },
  { status: "triaged", label: "Triaged" },
  { status: "accepted", label: "Accepted" },
  { status: "implemented", label: "Implemented" },
  { status: "verified", label: "Verified" },
  { status: "deferred", label: "Deferred" },
  { status: "rejected", label: "Rejected" },
];

/** Severities that should never quietly disappear. */
export const BLOCKING_SEVERITIES: FeedbackSeverity[] = ["major", "critical"];
