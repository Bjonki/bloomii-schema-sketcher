/**
 * Azure AI Hardware Agent Orchestrator — shared types.
 *
 * Mirrors backend `backend/app/agents/agent_types.py`. Cloud agents AUGMENT the
 * deterministic local systems, are grounded + cited, and only ever produce
 * PROPOSED actions the user approves. Hardware engineering scope only.
 */

import type { AiProvenance } from "@/lib/cloud";

export type AgentType =
  | "hardware_design_reviewer"
  | "component_datasheet_analyst"
  | "pcb_constraint_reviewer"
  | "firmware_bringup_assistant"
  | "test_plan_analyst"
  | "fmea_risk_analyst"
  | "expert_feedback_triage"
  | "manufacturing_pack_reviewer"
  | "compliance_precheck_assistant"
  | "engineering_copilot_cloud";

export type GroundingScope =
  | "current_revision"
  | "all_revisions"
  | "datasheets_only"
  | "internal_artifacts_only"
  | "expert_feedback_only"
  | "fmea_tests_only"
  | "components_only"
  | "manufacturing_only"
  | "custom";

export type AgentActionType =
  | "create_risk"
  | "create_fmea_item"
  | "create_test_case"
  | "create_pcb_constraint"
  | "update_component_note"
  | "create_expert_feedback_item"
  | "create_revision_change"
  | "update_requirement_link"
  | "add_design_rule_suppression_suggestion"
  | "generate_export"
  | "no_action";

export type ActionStatus = "proposed" | "approved" | "rejected";
export type AgentStatus = "queued" | "running" | "succeeded" | "failed" | "needs_review";
export type Confidence = "low" | "medium" | "high";

export interface AgentSource {
  artifactId: string;
  filename: string;
  artifactType: string;
  sectionTitle: string | null;
  pageNumber: number | null;
  revisionId: string;
  score: number;
  snippet: string;
}

export interface ToolCall {
  name: string;
  args: Record<string, unknown>;
  ok: boolean;
  resultSummary: string;
}

export interface ProposedAction {
  id: string;
  actionType: AgentActionType;
  title: string;
  description: string;
  targetModule: string;
  targetIds: string[];
  confidence: Confidence;
  requiresUserApproval: boolean;
  rationale: string;
  sourceCitations: AgentSource[];
  status: ActionStatus;
  payload: Record<string, unknown>;
}

export interface AgentOutput {
  summary: string;
  blockers: string[];
  warnings: string[];
  suggestedChanges: string[];
  assumptions: string[];
}

export interface CostEstimate {
  model: string;
  deployment: string | null;
  promptTokensEstimate: number;
  completionTokensEstimate: number;
  retrievedChunks: number;
  usedLiveModel: boolean;
  note: string;
}

export interface AgentRun {
  id: string;
  projectId: string;
  revisionId: string;
  agentType: AgentType;
  input: string;
  groundingScope: GroundingScope;
  retrievedSources: AgentSource[];
  toolCalls: ToolCall[];
  output: AgentOutput;
  proposedActions: ProposedAction[];
  status: AgentStatus;
  costEstimate: CostEstimate;
  provider: string;
  aiProvenance?: AiProvenance | null;
  createdAt: string;
  completedAt: string | null;
}

export interface AgentRunRequest {
  projectId: string;
  revisionId: string;
  agentType: AgentType;
  input: string;
  groundingScope: GroundingScope;
  projectContext: Record<string, unknown>;
  requireLiveAi?: boolean;
  options: Record<string, unknown>;
}

export interface AgentCatalog {
  agents: { type: AgentType; label: string }[];
  tools: { name: string; description: string; kind: string }[];
}

// --- Primary conversational assistant (/agents/ask) ------------------------

export type IntentCategory =
  | "hardware_readiness"
  | "pcb_constraints"
  | "component_or_datasheet"
  | "fmea_or_risk"
  | "test_plan"
  | "expert_feedback"
  | "manufacturing_or_pilot"
  | "project_guidance"
  | "bloomii_product_strategy"
  | "plant_care_greenhouse_guidance"
  | "app_usage_help"
  | "out_of_scope"
  | "ambiguous";

export type ResponseMode =
  | "conversational"
  | "specialist_review"
  | "proposal"
  | "clarification"
  | "scope_guard";

export interface IntentClassification {
  intent: IntentCategory;
  confidence: number;
  reason: string;
  recommendedAgent: AgentType | null;
  requiresRetrieval: boolean;
  requiresLiveAi: boolean;
  allowProjectActions: boolean;
  responseMode: ResponseMode;
}

export interface RetrievalProvenance {
  searchUsed: boolean;
  groundedSourcesCount: number;
  sources: string[];
}

export interface AskRequest {
  projectId: string;
  revisionId?: string;
  message: string;
  requireLiveAi?: boolean;
  requireGrounding?: boolean;
  mode?: string;
  projectContext?: Record<string, unknown>;
}

export interface AskResponse {
  answer: string;
  intent: IntentClassification;
  aiProvenance?: AiProvenance | null;
  retrievalProvenance?: RetrievalProvenance | null;
  findings: string[];
  proposedActions: ProposedAction[];
  suggestedNextPrompts: string[];
  scopeGuarded: boolean;
}

export const INTENT_LABELS: Record<IntentCategory, string> = {
  hardware_readiness: "Hardware readiness",
  pcb_constraints: "PCB constraints",
  component_or_datasheet: "Component / datasheet",
  fmea_or_risk: "FMEA / risk",
  test_plan: "Test plan",
  expert_feedback: "Expert feedback",
  manufacturing_or_pilot: "Manufacturing / pilot",
  project_guidance: "Project guidance",
  bloomii_product_strategy: "Bloomii product",
  plant_care_greenhouse_guidance: "Greenhouse plant-care",
  app_usage_help: "App help",
  out_of_scope: "Out of scope",
  ambiguous: "Needs clarification",
};

export const AGENT_LABELS: Record<AgentType, string> = {
  hardware_design_reviewer: "Hardware Design Reviewer",
  component_datasheet_analyst: "Component / Datasheet Analyst",
  pcb_constraint_reviewer: "PCB Constraint Reviewer",
  firmware_bringup_assistant: "Firmware Bring-Up Assistant",
  test_plan_analyst: "Test Plan Analyst",
  fmea_risk_analyst: "FMEA Risk Analyst",
  expert_feedback_triage: "Expert Feedback Triage Agent",
  manufacturing_pack_reviewer: "Manufacturing Pack Reviewer",
  compliance_precheck_assistant: "Compliance Pre-Check Assistant",
  engineering_copilot_cloud: "Engineering Copilot (Cloud Mode)",
};

export const AGENT_OPTIONS: { value: AgentType; label: string }[] = (
  Object.keys(AGENT_LABELS) as AgentType[]
).map((v) => ({ value: v, label: AGENT_LABELS[v] }));

export const GROUNDING_SCOPE_OPTIONS: { value: GroundingScope; label: string }[] = [
  { value: "current_revision", label: "Current revision" },
  { value: "all_revisions", label: "All revisions" },
  { value: "datasheets_only", label: "Datasheets only" },
  { value: "internal_artifacts_only", label: "Internal artifacts only" },
  { value: "expert_feedback_only", label: "Expert feedback only" },
  { value: "fmea_tests_only", label: "FMEA & tests only" },
  { value: "components_only", label: "Components only" },
  { value: "manufacturing_only", label: "Manufacturing only" },
  { value: "custom", label: "Custom (no scope filter)" },
];

export const ACTION_TYPE_LABELS: Record<AgentActionType, string> = {
  create_risk: "Create risk",
  create_fmea_item: "Create FMEA item",
  create_test_case: "Create test case",
  create_pcb_constraint: "Create PCB constraint",
  update_component_note: "Update component note",
  create_expert_feedback_item: "Create expert feedback item",
  create_revision_change: "Create revision change",
  update_requirement_link: "Update requirement link",
  add_design_rule_suppression_suggestion: "Suggest design-rule suppression",
  generate_export: "Generate export",
  no_action: "No action",
};

/** Default quick runs shown on the Agent Runs page. */
export interface QuickRun {
  label: string;
  agentType: AgentType;
  scope: GroundingScope;
  input: string;
}

export const QUICK_RUNS: QuickRun[] = [
  { label: "Review Rev 0.1 for expert review", agentType: "hardware_design_reviewer", scope: "current_revision", input: "Review the current revision for expert-review readiness and PCB-prep blockers." },
  { label: "Find PCB blockers", agentType: "pcb_constraint_reviewer", scope: "current_revision", input: "Check PCB constraints for blockers before PCB prep." },
  { label: "Analyze uploaded ESP32 datasheet", agentType: "component_datasheet_analyst", scope: "datasheets_only", input: "Analyze the ESP32 module datasheet and relate it to our design." },
  { label: "Improve FMEA from current architecture", agentType: "fmea_risk_analyst", scope: "all_revisions", input: "Suggest missing failure modes and mitigations for the current architecture." },
  { label: "Find missing tests", agentType: "test_plan_analyst", scope: "fmea_tests_only", input: "Which top requirements and FMEA risks lack tests?" },
  { label: "Triage expert feedback", agentType: "expert_feedback_triage", scope: "expert_feedback_only", input: "Classify the latest expert feedback into an action register." },
  { label: "Review pilot manufacturing pack", agentType: "manufacturing_pack_reviewer", scope: "manufacturing_only", input: "Check pilot pack completeness and stop gates." },
];
