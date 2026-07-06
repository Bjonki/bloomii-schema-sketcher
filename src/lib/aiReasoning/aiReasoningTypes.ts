/**
 * AI-Enhanced Engineering Reasoning Layer — shared types.
 *
 * Mirrors backend `backend/app/ai_reasoning/`. Azure AI explains and enriches
 * the deterministic engineering systems; it never replaces them. Every result
 * is grounded, cited, and produces PROPOSALS the user approves. Hardware-only.
 */

export type ReasoningKind =
  | "rule_explanation"
  | "rule_suggestion"
  | "fmea_enrichment"
  | "test_gaps"
  | "impact_narrative"
  | "pcb_blockers";

export type ProposalType = "design_rule" | "fmea_item" | "test_case" | "mitigation" | "change_request";

export type Confidence = "low" | "medium" | "high";

export interface ReasoningSource {
  kind: string;
  ref: string;
  filename: string;
  page: number | null;
  snippet: string;
  score: number;
}

export interface ReasoningProposal {
  id: string;
  proposalType: ProposalType;
  title: string;
  description: string;
  rationale: string;
  severity: string;
  dueStage: string;
  targetModule: string;
  payload: Record<string, unknown>;
  sourceCitations: ReasoningSource[];
  confidence: Confidence;
  requiresUserApproval: boolean;
}

export interface ReasoningSection {
  title: string;
  body: string;
  items: string[];
}

export interface ReasoningResult {
  kind: ReasoningKind;
  summary: string;
  sections: ReasoningSection[];
  proposals: ReasoningProposal[];
  sourceCitations: ReasoningSource[];
  assumptions: string[];
  suppressionReasonable: boolean | null;
  confidence: Confidence;
  usedLiveModel: boolean;
  disclaimer: string;
  createdAt: string;
}

export interface ReasoningRequest {
  projectId: string;
  revisionId?: string;
  query?: string;
  scope?: string;
  projectContext: Record<string, unknown>;
  input?: Record<string, unknown>;
}

export const PROPOSAL_TYPE_LABELS: Record<ProposalType, string> = {
  design_rule: "Design rule",
  fmea_item: "FMEA item",
  test_case: "Test case",
  mitigation: "Mitigation",
  change_request: "Change request",
};

export const KIND_LABELS: Record<ReasoningKind, string> = {
  rule_explanation: "Rule explanation",
  rule_suggestion: "Rule suggestion",
  fmea_enrichment: "FMEA enrichment",
  test_gaps: "Test gaps",
  impact_narrative: "Impact narrative",
  pcb_blockers: "PCB blockers",
};
