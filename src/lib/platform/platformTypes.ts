/**
 * Platform integration layer — shared types.
 *
 * This layer stitches the local engineering cockpit together with the Azure
 * cloud backbone, the AI pipelines, and the secure MCP gateway so the product
 * feels like ONE coherent, cloud-powered hardware-intelligence system.
 *
 * Platform principles (enforced throughout):
 *  - Local-first still works fully offline. Cloud ADDS intelligence, never
 *    unchecked authority.
 *  - Deterministic rules remain the source of hard blockers.
 *  - AI proposes; humans approve. MCP is gated and audited.
 *  - Hardware-only scope. No manufacturing / certification claims.
 */

import type { Tone } from "@/components/ui";
import type { CloudResourceState, CloudStatus } from "@/lib/cloud";
import type { McpAuditEvent, McpInvocation } from "@/lib/mcp";

// ---------------------------------------------------------------------------
// Readiness categories
// ---------------------------------------------------------------------------

export type PlatformCategoryId =
  | "local_engineering_core"
  | "azure_connection"
  | "storage"
  | "database"
  | "ai_search"
  | "embeddings"
  | "azure_openai"
  | "document_intelligence"
  | "agent_orchestrator"
  | "datasheet_pipeline"
  | "feedback_pipeline"
  | "test_intelligence"
  | "mcp_gateway"
  | "observability"
  | "security"
  | "cost_controls";

export const PLATFORM_CATEGORY_IDS: PlatformCategoryId[] = [
  "local_engineering_core",
  "azure_connection",
  "storage",
  "database",
  "ai_search",
  "embeddings",
  "azure_openai",
  "document_intelligence",
  "agent_orchestrator",
  "datasheet_pipeline",
  "feedback_pipeline",
  "test_intelligence",
  "mcp_gateway",
  "observability",
  "security",
  "cost_controls",
];

/**
 * Where a capability runs.
 *  - local: works entirely on-device (no backend needed)
 *  - hybrid: works locally (deterministic) and is ENHANCED by the cloud
 *  - cloud: only meaningful when the Azure backend is connected
 */
export type PlatformCapabilityMode = "local" | "hybrid" | "cloud";

/**
 * Health of a single platform capability.
 *  - ready: configured + healthy
 *  - degraded: reachable but impaired
 *  - not_configured: cloud resource not set up (or cloud is off)
 *  - error: reachable but failing
 *  - local_only: a hybrid capability running in local/deterministic mode
 *  - unknown: cloud is on but state could not be determined
 */
export type PlatformReadinessState =
  | "ready"
  | "degraded"
  | "not_configured"
  | "error"
  | "local_only"
  | "unknown";

export type PlatformCategoryGroup = "engineering" | "connection" | "data" | "ai" | "gateway" | "governance";

export interface PlatformCategory {
  id: PlatformCategoryId;
  label: string;
  group: PlatformCategoryGroup;
  mode: PlatformCapabilityMode;
  state: PlatformReadinessState;
  /** Short human-readable status detail. */
  detail: string;
  /** Optional next step to improve this capability. */
  remediation?: string;
}

/** Overall operating mode of the whole platform. */
export type PlatformMode = "local_first" | "cloud_powered" | "cloud_degraded";

export interface PlatformHeadlineStatus {
  key: string;
  label: string;
  state: PlatformReadinessState;
  detail: string;
}

export interface PlatformReadiness {
  generatedAt: string;
  mode: PlatformMode;
  cloudEnabled: boolean;
  backendReachable: boolean;
  environment: string;
  authMode: string;
  signedInUser: string | null;
  /** 0..100 — share of applicable capabilities that are ready. */
  score: number;
  categories: PlatformCategory[];
  /** The nine headline statuses surfaced in the cockpit + status hero. */
  headline: PlatformHeadlineStatus[];
  /** Cost guardrail snapshot (mirrors backend). */
  costGuardrail: {
    enabled: boolean;
    dailyUsdLimit: number | null;
    warningOnly: boolean;
  } | null;
}

// ---------------------------------------------------------------------------
// Unified job monitor
// ---------------------------------------------------------------------------

export type UnifiedJobKind =
  | "ingestion"
  | "parsing"
  | "embedding"
  | "agent_run"
  | "mcp_invocation"
  | "test_analysis"
  | "export";

export type UnifiedJobStatus =
  | "queued"
  | "running"
  | "succeeded"
  | "failed"
  | "cancelled"
  | "blocked"
  | "timed_out"
  | "pending_approval";

export type UnifiedJobSource = "cloud" | "mcp" | "local";

export interface UnifiedJob {
  id: string;
  kind: UnifiedJobKind;
  title: string;
  status: UnifiedJobStatus;
  progress: number; // 0..100
  detail: string;
  logs: string[];
  source: UnifiedJobSource;
  createdAt: string;
  updatedAt: string;
  canRetry: boolean;
  canCancel: boolean;
}

// ---------------------------------------------------------------------------
// Unified artifact library
// ---------------------------------------------------------------------------

export type UnifiedArtifactKind =
  | "generated_export"
  | "datasheet"
  | "expert_feedback_doc"
  | "test_log"
  | "firmware_file"
  | "manufacturing_pack"
  | "other";

export type UnifiedArtifactStatus =
  | "local_only"
  | "synced"
  | "parsed"
  | "indexed"
  | "stale"
  | "used_by_agent";

export interface UnifiedArtifact {
  id: string;
  kind: UnifiedArtifactKind;
  name: string;
  status: UnifiedArtifactStatus;
  origin: "local" | "cloud";
  detail: string;
  sizeBytes: number | null;
  updatedAt: string | null;
}

// ---------------------------------------------------------------------------
// Unified AI suggestions inbox
// ---------------------------------------------------------------------------

export type AiSuggestionSource =
  | "datasheet_extraction"
  | "expert_feedback_classifier"
  | "fmea_enricher"
  | "test_gap_analyzer"
  | "agent_run"
  | "copilot_cloud"
  | "local_analyzer";

/** The engineering artifact a suggestion can be converted into. */
export type AiSuggestionTarget =
  | "risk"
  | "fmea_item"
  | "test_case"
  | "pcb_constraint"
  | "component_note"
  | "revision_change"
  | "expert_feedback";

export type AiSuggestionStatus = "new" | "edited" | "approved" | "rejected" | "converted";

export interface AiSuggestion {
  id: string;
  source: AiSuggestionSource;
  title: string;
  body: string;
  /** Suggested conversion target (the user may pick another). */
  suggestedTarget: AiSuggestionTarget;
  /** Confidence 0..1 when provided by an AI source. */
  confidence: number | null;
  status: AiSuggestionStatus;
  /** Where the suggestion came from (e.g. datasheet filename, agent name). */
  originLabel: string;
  createdAt: string;
}

// ---------------------------------------------------------------------------
// Label + tone maps (UI helpers)
// ---------------------------------------------------------------------------

export const PLATFORM_CATEGORY_LABELS: Record<PlatformCategoryId, string> = {
  local_engineering_core: "Local Engineering Core",
  azure_connection: "Azure Connection",
  storage: "Blob Storage",
  database: "Database",
  ai_search: "Azure AI Search",
  embeddings: "Embeddings",
  azure_openai: "Azure OpenAI / Foundry",
  document_intelligence: "Document Intelligence",
  agent_orchestrator: "Agent Orchestrator",
  datasheet_pipeline: "Datasheet Pipeline",
  feedback_pipeline: "Feedback Pipeline",
  test_intelligence: "Test Intelligence",
  mcp_gateway: "MCP Gateway",
  observability: "Observability",
  security: "Security",
  cost_controls: "Cost Controls",
};

export const READINESS_STATE_LABELS: Record<PlatformReadinessState, string> = {
  ready: "Ready",
  degraded: "Degraded",
  not_configured: "Not configured",
  error: "Error",
  local_only: "Local only",
  unknown: "Unknown",
};

export const READINESS_STATE_TONE: Record<PlatformReadinessState, Tone> = {
  ready: "green",
  degraded: "amber",
  not_configured: "slate",
  error: "red",
  local_only: "blue",
  unknown: "slate",
};

export const PLATFORM_MODE_LABELS: Record<PlatformMode, string> = {
  local_first: "Local-first",
  cloud_powered: "Cloud-powered",
  cloud_degraded: "Cloud (degraded)",
};

export const PLATFORM_MODE_TONE: Record<PlatformMode, Tone> = {
  local_first: "blue",
  cloud_powered: "green",
  cloud_degraded: "amber",
};

export const SUGGESTION_SOURCE_LABELS: Record<AiSuggestionSource, string> = {
  datasheet_extraction: "Datasheet extraction",
  expert_feedback_classifier: "Expert-feedback classifier",
  fmea_enricher: "FMEA enricher",
  test_gap_analyzer: "Test-gap analyzer",
  agent_run: "Agent run",
  copilot_cloud: "Copilot (cloud)",
  local_analyzer: "Local analyzer",
};

export const SUGGESTION_TARGET_LABELS: Record<AiSuggestionTarget, string> = {
  risk: "Risk",
  fmea_item: "FMEA item",
  test_case: "Test case",
  pcb_constraint: "PCB constraint",
  component_note: "Component note",
  revision_change: "Revision change",
  expert_feedback: "Expert-feedback item",
};

export const SUGGESTION_TARGET_OPTIONS: { value: AiSuggestionTarget; label: string }[] = (
  Object.keys(SUGGESTION_TARGET_LABELS) as AiSuggestionTarget[]
).map((v) => ({ value: v, label: SUGGESTION_TARGET_LABELS[v] }));

export const ARTIFACT_STATUS_LABELS: Record<UnifiedArtifactStatus, string> = {
  local_only: "Local only",
  synced: "Synced",
  parsed: "Parsed",
  indexed: "Indexed",
  stale: "Stale",
  used_by_agent: "Used by agent",
};

export const ARTIFACT_STATUS_TONE: Record<UnifiedArtifactStatus, Tone> = {
  local_only: "slate",
  synced: "blue",
  parsed: "violet",
  indexed: "green",
  stale: "amber",
  used_by_agent: "green",
};

export const JOB_STATUS_LABELS: Record<UnifiedJobStatus, string> = {
  queued: "Queued",
  running: "Running",
  succeeded: "Succeeded",
  failed: "Failed",
  cancelled: "Cancelled",
  blocked: "Blocked by policy",
  timed_out: "Timed out",
  pending_approval: "Pending approval",
};

export const JOB_STATUS_TONE: Record<UnifiedJobStatus, Tone> = {
  queued: "slate",
  running: "blue",
  succeeded: "green",
  failed: "red",
  cancelled: "slate",
  blocked: "red",
  timed_out: "amber",
  pending_approval: "amber",
};

export const JOB_KIND_LABELS: Record<UnifiedJobKind, string> = {
  ingestion: "Ingestion",
  parsing: "Parsing",
  embedding: "Embedding",
  agent_run: "Agent run",
  mcp_invocation: "MCP invocation",
  test_analysis: "Test analysis",
  export: "Export",
};

// ---------------------------------------------------------------------------
// Mapping helpers (cloud + mcp -> unified)
// ---------------------------------------------------------------------------

export function resourceStateToReadiness(
  state: CloudResourceState,
  mode: PlatformCapabilityMode,
): PlatformReadinessState {
  switch (state) {
    case "ok":
      return "ready";
    case "degraded":
      return "degraded";
    case "error":
      return "error";
    case "unconfigured":
      return mode === "hybrid" ? "local_only" : "not_configured";
    default:
      return "unknown";
  }
}

const MCP_STATUS_MAP: Record<McpInvocation["status"], UnifiedJobStatus> = {
  queued: "queued",
  running: "running",
  succeeded: "succeeded",
  failed: "failed",
  blocked_by_policy: "blocked",
  timed_out: "timed_out",
};

export function mcpInvocationToJob(inv: McpInvocation): UnifiedJob {
  const pendingApproval = inv.approvalStatus === "pending";
  const status: UnifiedJobStatus = pendingApproval ? "pending_approval" : MCP_STATUS_MAP[inv.status] ?? "queued";
  const progress = status === "succeeded" ? 100 : status === "running" ? 60 : status === "queued" || status === "pending_approval" ? 10 : 0;
  const logs = [
    `Tool ${inv.toolName} on ${inv.serverName}`,
    inv.reason ? `Reason: ${inv.reason}` : "",
    inv.policyReason ? `Policy: ${inv.policyReason}` : "",
    inv.resultSummary ? `Result: ${inv.resultSummary}` : "",
  ].filter(Boolean);
  return {
    id: inv.id,
    kind: "mcp_invocation",
    title: `${inv.serverName} · ${inv.toolName}`,
    status,
    progress,
    detail: `${inv.riskLevel} risk · requested by ${inv.requestedBy}`,
    logs,
    source: "mcp",
    createdAt: inv.createdAt,
    updatedAt: inv.updatedAt,
    canRetry: status === "failed" || status === "timed_out",
    canCancel: pendingApproval,
  };
}

const AUDIT_TO_ARTIFACT_NOOP = 0; // placeholder to keep tree-shaking honest
void AUDIT_TO_ARTIFACT_NOOP;

/** True when the platform can reach a live cloud backend. */
export function isCloudReachable(status: CloudStatus | null): boolean {
  return !!status && (status.backend === "ok" || status.backend === "degraded");
}

/** Summarize MCP audit for the cloud execution pack. */
export function summarizeMcpAudit(events: McpAuditEvent[]): {
  total: number;
  byStatus: Record<string, number>;
  highRisk: number;
} {
  const byStatus: Record<string, number> = {};
  let highRisk = 0;
  for (const e of events) {
    byStatus[e.status] = (byStatus[e.status] ?? 0) + 1;
    if (e.riskLevel === "high" || e.riskLevel === "critical") highRisk += 1;
  }
  return { total: events.length, byStatus, highRisk };
}
