/**
 * Expert Feedback + Document Intelligence Pipeline — shared types.
 *
 * Mirrors backend `backend/app/feedback_doc/`. Hardware engineering scope only.
 * Upload/paste expert feedback, classify + link + propose actions. Nothing is
 * applied without user approval; original wording is preserved.
 */

export type DocumentType =
  | "expert_review_pdf"
  | "email"
  | "transcript"
  | "annotated_image"
  | "schematic_notes"
  | "pcb_notes"
  | "manufacturing_notes"
  | "compliance_notes"
  | "firmware_notes"
  | "other";

export type ReviewerRole =
  | "electronics_engineer"
  | "pcb_designer"
  | "firmware_engineer"
  | "industrial_designer"
  | "manufacturing_advisor"
  | "compliance_advisor"
  | "hardware_generalist"
  | "unknown";

export type FeedbackCategory =
  | "power"
  | "usb_c"
  | "regulator"
  | "esp32_mcu"
  | "rf_antenna"
  | "temp_humidity"
  | "soil_probe"
  | "light_sensor"
  | "connector"
  | "enclosure"
  | "firmware"
  | "telemetry"
  | "debug_test"
  | "pcb_layout"
  | "bom_component"
  | "manufacturability"
  | "compliance"
  | "scope"
  | "safety"
  | "documentation"
  | "unknown";

export type FeedbackSeverity = "critical" | "major" | "warning" | "suggestion" | "info";

export type FeedbackType =
  | "issue"
  | "risk"
  | "recommendation"
  | "question"
  | "required_change"
  | "optional_improvement"
  | "test_recommendation"
  | "documentation_note";

export type DueStage =
  | "before_expert_review"
  | "before_pcb_layout"
  | "before_pcb_manufacture"
  | "before_bringup"
  | "before_greenhouse_test"
  | "before_pilot"
  | "future";

export type ParseStatus = "not_parsed" | "parsing" | "parsed" | "failed";
export type ClassificationStatus = "not_classified" | "classifying" | "classified" | "failed";

export type LinkTargetType =
  | "requirement"
  | "block"
  | "component"
  | "net"
  | "pcb_constraint"
  | "firmware"
  | "test"
  | "fmea";

export type FeedbackActionType =
  | "create_expert_feedback_item"
  | "create_expert_action"
  | "create_change_request"
  | "create_fmea_item"
  | "create_test_case"
  | "create_pcb_constraint"
  | "create_component_warning"
  | "create_compliance_note"
  | "no_action";

export type Confidence = "low" | "medium" | "high";

export interface SourceCitation {
  documentId: string;
  filename: string;
  page: number | null;
  location: string;
  text: string;
}

export interface SuggestedLink {
  targetType: LinkTargetType;
  targetId: string;
  targetName: string;
  confidence: Confidence;
}

export interface ProposedFeedbackItem {
  title: string;
  summary: string;
  category: FeedbackCategory;
  severity: FeedbackSeverity;
  feedbackType: FeedbackType;
  dueStage: DueStage;
  affectedArtifacts: string[];
}

export interface ParsedFeedbackSegment {
  id: string;
  documentId: string;
  projectId: string;
  text: string;
  pageNumber: number | null;
  sourceLocation: string;
  detectedCategory: FeedbackCategory;
  detectedSeverity: FeedbackSeverity;
  confidence: Confidence;
  suggestedLinks: SuggestedLink[];
  proposedFeedbackItem: ProposedFeedbackItem;
  approved: boolean;
}

export interface FeedbackActionProposal {
  id: string;
  actionType: FeedbackActionType;
  title: string;
  description: string;
  targetModule: string;
  segmentIds: string[];
  payload: Record<string, unknown>;
  sourceCitations: SourceCitation[];
  confidence: Confidence;
  requiresUserApproval: boolean;
}

export interface FeedbackClassificationOutput {
  documentId: string;
  feedbackItems: ParsedFeedbackSegment[];
  summary: string;
  criticalIssues: string[];
  majorIssues: string[];
  suggestions: string[];
  openQuestions: string[];
  proposedActions: FeedbackActionProposal[];
  sourceCitations: SourceCitation[];
  usedLiveModel: boolean;
}

export interface FeedbackDocument {
  id: string;
  projectId: string;
  revisionId: string;
  filename: string;
  contentType: string;
  documentType: DocumentType;
  reviewerName: string;
  reviewerRole: ReviewerRole;
  reviewedArtifacts: string[];
  artifactId: string;
  blobPath: string;
  hash: string;
  parseStatus: ParseStatus;
  classificationStatus: ClassificationStatus;
  pageCount: number;
  segmentCount: number;
  approvedCount: number;
  createdAt: string;
}

export interface PasteRequest {
  projectId: string;
  revisionId?: string;
  text: string;
  filename?: string;
  documentType?: DocumentType;
  reviewerName?: string;
  reviewerRole?: ReviewerRole;
  reviewedArtifacts?: string[];
}

export interface ClassifyRequest {
  projectContext: Record<string, unknown>;
}

export interface ApplyRequest {
  segmentIds: string[];
  actionIds: string[];
}

export interface ApplyResponse {
  proposals: FeedbackActionProposal[];
  combinedFeedbackText: string;
  approvedSegmentCount: number;
}

export const DOCUMENT_TYPE_LABELS: Record<DocumentType, string> = {
  expert_review_pdf: "Expert review PDF",
  email: "Email",
  transcript: "Meeting transcript",
  annotated_image: "Annotated image",
  schematic_notes: "Schematic notes",
  pcb_notes: "PCB designer notes",
  manufacturing_notes: "Manufacturing notes",
  compliance_notes: "Compliance notes",
  firmware_notes: "Firmware notes",
  other: "Other",
};

export const REVIEWER_ROLE_LABELS: Record<ReviewerRole, string> = {
  electronics_engineer: "Electronics engineer",
  pcb_designer: "PCB designer",
  firmware_engineer: "Firmware engineer",
  industrial_designer: "Industrial designer",
  manufacturing_advisor: "Manufacturing advisor",
  compliance_advisor: "Compliance advisor",
  hardware_generalist: "Hardware generalist",
  unknown: "Unknown",
};

export const SEVERITY_LABELS: Record<FeedbackSeverity, string> = {
  critical: "Critical",
  major: "Major",
  warning: "Warning",
  suggestion: "Suggestion",
  info: "Info",
};

export const ACTION_TYPE_LABELS: Record<FeedbackActionType, string> = {
  create_expert_feedback_item: "Create feedback item",
  create_expert_action: "Create expert action",
  create_change_request: "Create change request",
  create_fmea_item: "Create FMEA item",
  create_test_case: "Create test case",
  create_pcb_constraint: "Create PCB constraint",
  create_component_warning: "Create component warning",
  create_compliance_note: "Create compliance note",
  no_action: "No action",
};

export const DOCUMENT_TYPE_OPTIONS: { value: DocumentType; label: string }[] = (
  Object.keys(DOCUMENT_TYPE_LABELS) as DocumentType[]
).map((v) => ({ value: v, label: DOCUMENT_TYPE_LABELS[v] }));

export const REVIEWER_ROLE_OPTIONS: { value: ReviewerRole; label: string }[] = (
  Object.keys(REVIEWER_ROLE_LABELS) as ReviewerRole[]
).map((v) => ({ value: v, label: REVIEWER_ROLE_LABELS[v] }));
