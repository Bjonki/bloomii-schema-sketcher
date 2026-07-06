import type { Tone } from "@/components/ui";

/**
 * Hardware Compliance Pre-Check — data model.
 *
 * This module is a STRUCTURED PRE-CHECK ONLY. It does not certify the product,
 * does not provide legal advice, and does not replace qualified compliance
 * testing or regulatory advisors. It exists to raise early awareness, build a
 * documentation checklist, and prepare good questions for real advisors.
 */

export const COMPLIANCE_DISCLAIMER =
  "Pre-check only — not a certification, legal advice, or a substitute for qualified compliance testing and regulatory advisors. Bloomii is not certified or declared conformant on the basis of anything in this module.";

// ---------- enums ----------

export const COMPLIANCE_REGIONS = ["eu", "uk", "us_future", "global_future", "unknown"] as const;
export type ComplianceRegion = (typeof COMPLIANCE_REGIONS)[number];

export const COMPLIANCE_RELEVANCES = [
  "relevant_now",
  "relevant_later",
  "not_relevant_current_scope",
  "needs_advisor",
] as const;
export type ComplianceRelevance = (typeof COMPLIANCE_RELEVANCES)[number];

export const AREA_STATUSES = [
  "not_started",
  "awareness_only",
  "advisor_needed",
  "evidence_collecting",
  "reviewed",
  "not_applicable",
] as const;
export type AreaStatus = (typeof AREA_STATUSES)[number];

export const CHECKLIST_PRIORITIES = [
  "must_before_commercial",
  "should_before_pilot",
  "awareness",
  "future",
] as const;
export type CompliancePriority = (typeof CHECKLIST_PRIORITIES)[number];

export const CHECKLIST_ITEM_STATUSES = [
  "open",
  "in_progress",
  "done",
  "not_applicable",
  "needs_advisor",
] as const;
export type ChecklistItemStatus = (typeof CHECKLIST_ITEM_STATUSES)[number];

export const COMPLIANCE_SEVERITIES = ["low", "medium", "high", "critical"] as const;
export type ComplianceSeverity = (typeof COMPLIANCE_SEVERITIES)[number];

export const RISK_STATUSES = ["open", "mitigating", "advisor_needed", "accepted", "resolved"] as const;
export type RiskStatus = (typeof RISK_STATUSES)[number];

export const ADVISOR_ROLES = [
  "electronics_compliance",
  "rf_radio",
  "manufacturing",
  "industrial_designer",
  "legal_regulatory",
] as const;
export type AdvisorRole = (typeof ADVISOR_ROLES)[number];

// ---------- entities ----------

export interface ComplianceArea {
  id: string;
  name: string;
  region: ComplianceRegion;
  relevance: ComplianceRelevance;
  description: string;
  whyItMatters: string;
  currentScopeNotes: string;
  requiredEvidence: string[];
  linkedHardwareFeatures: string[];
  linkedRisks: string[];
  status: AreaStatus;
  advisorRoles: AdvisorRole[];
  advisorQuestions: string[];
  notes: string;
}

export interface ComplianceChecklistItem {
  id: string;
  areaId: string;
  title: string;
  description: string;
  priority: CompliancePriority;
  status: ChecklistItemStatus;
  evidence: string;
  relatedArtifacts: string[];
  notes: string;
}

export interface ComplianceRisk {
  id: string;
  title: string;
  description: string;
  severity: ComplianceSeverity;
  relatedAreaIds: string[];
  relatedBlockIds: string[];
  mitigation: string;
  advisorQuestion: string;
  status: RiskStatus;
}

/**
 * Hardware signals derived (best-effort) from the rest of the project so the
 * engine can raise "you added X but haven't considered its compliance" warnings.
 */
export interface HardwareComplianceSignals {
  hasRadio: boolean;
  hasBatteryCharger: boolean;
  hasMainsOrRelay: boolean;
  powerAdapterSupplied: boolean;
  ipRatingClaimed: boolean;
  enclosureMaterialKnown: boolean;
  pilotOrCommercialIntent: boolean;
}

// ---------- labels ----------

export const REGION_LABEL: Record<ComplianceRegion, string> = {
  eu: "EU",
  uk: "UK",
  us_future: "US (future)",
  global_future: "Global (future)",
  unknown: "Unknown",
};

export const RELEVANCE_LABEL: Record<ComplianceRelevance, string> = {
  relevant_now: "Relevant now",
  relevant_later: "Relevant later",
  not_relevant_current_scope: "Not relevant (current scope)",
  needs_advisor: "Needs advisor",
};

export const RELEVANCE_TONE: Record<ComplianceRelevance, Tone> = {
  relevant_now: "amber",
  relevant_later: "blue",
  not_relevant_current_scope: "slate",
  needs_advisor: "violet",
};

export const AREA_STATUS_LABEL: Record<AreaStatus, string> = {
  not_started: "Not started",
  awareness_only: "Awareness only",
  advisor_needed: "Advisor needed",
  evidence_collecting: "Collecting evidence",
  reviewed: "Reviewed",
  not_applicable: "Not applicable",
};

export const AREA_STATUS_TONE: Record<AreaStatus, Tone> = {
  not_started: "slate",
  awareness_only: "blue",
  advisor_needed: "violet",
  evidence_collecting: "amber",
  reviewed: "green",
  not_applicable: "slate",
};

export const PRIORITY_LABEL: Record<CompliancePriority, string> = {
  must_before_commercial: "Must before commercial",
  should_before_pilot: "Should before pilot",
  awareness: "Awareness",
  future: "Future",
};

export const PRIORITY_TONE: Record<CompliancePriority, Tone> = {
  must_before_commercial: "red",
  should_before_pilot: "amber",
  awareness: "blue",
  future: "slate",
};

export const CHECKLIST_ITEM_STATUS_LABEL: Record<ChecklistItemStatus, string> = {
  open: "Open",
  in_progress: "In progress",
  done: "Done",
  not_applicable: "N/A",
  needs_advisor: "Needs advisor",
};

export const CHECKLIST_ITEM_STATUS_TONE: Record<ChecklistItemStatus, Tone> = {
  open: "slate",
  in_progress: "amber",
  done: "green",
  not_applicable: "slate",
  needs_advisor: "violet",
};

export const SEVERITY_LABEL: Record<ComplianceSeverity, string> = {
  low: "Low",
  medium: "Medium",
  high: "High",
  critical: "Critical",
};

export const SEVERITY_TONE: Record<ComplianceSeverity, Tone> = {
  low: "slate",
  medium: "amber",
  high: "orange",
  critical: "red",
};

export const RISK_STATUS_LABEL: Record<RiskStatus, string> = {
  open: "Open",
  mitigating: "Mitigating",
  advisor_needed: "Advisor needed",
  accepted: "Accepted",
  resolved: "Resolved",
};

export const RISK_STATUS_TONE: Record<RiskStatus, Tone> = {
  open: "red",
  mitigating: "amber",
  advisor_needed: "violet",
  accepted: "blue",
  resolved: "green",
};

export const ADVISOR_ROLE_LABEL: Record<AdvisorRole, string> = {
  electronics_compliance: "Electronics compliance advisor",
  rf_radio: "RF / radio advisor",
  manufacturing: "Manufacturing advisor",
  industrial_designer: "Industrial designer",
  legal_regulatory: "Legal / regulatory advisor",
};

/** Risk statuses that still need attention (not accepted/resolved). */
export const OPEN_RISK_STATUSES: RiskStatus[] = ["open", "mitigating", "advisor_needed"];
