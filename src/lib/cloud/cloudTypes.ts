/**
 * Cloud backbone — shared TypeScript types.
 *
 * These mirror the Pydantic models in `backend/app/models/`. The frontend never
 * holds Azure secrets: it only ever talks to the Bloomii backend API, which owns
 * all Azure credentials via Managed Identity / Key Vault.
 *
 * Everything here is hardware-engineering scoped (projects, artifacts, ingestion,
 * hardware-intelligence agents). No marketing / pricing / GTM concepts.
 */

// ---------------------------------------------------------------------------
// Enums (kept as string-literal unions so they are erasable + strict-safe)
// ---------------------------------------------------------------------------

export type CloudSyncStatus =
  | "local_only" // never pushed to cloud
  | "synced" // local + cloud match
  | "local_newer" // local has unpushed changes
  | "cloud_newer" // cloud has changes not pulled
  | "conflict" // both changed since last sync — manual merge required
  | "unknown";

export type CloudArtifactType =
  | "hardware_brief"
  | "datasheet"
  | "schematic_export"
  | "bom"
  | "expert_feedback"
  | "fmea"
  | "test_report"
  | "firmware"
  | "telemetry_contract"
  | "pcb_constraints"
  | "manufacturing_pack"
  | "image"
  | "other";

export type CloudParsedStatus = "not_parsed" | "parsing" | "parsed" | "failed";
export type CloudIndexedStatus = "not_indexed" | "indexing" | "indexed" | "failed";

export type CloudJobType =
  | "artifact_ingestion"
  | "document_parse"
  | "search_index_update"
  | "agent_run"
  | "datasheet_analysis"
  | "design_review"
  | "component_research"
  | "expert_feedback_analysis"
  | "mcp_invocation";

export type CloudJobStatus =
  | "queued"
  | "running"
  | "succeeded"
  | "failed"
  | "cancelled";

export type CloudAgentType =
  | "design_review"
  | "component_research"
  | "datasheet_analysis"
  | "expert_feedback_analysis"
  | "rag_answer";

export type CloudContextScope =
  | "project"
  | "revision"
  | "artifacts"
  | "global";

// ---------------------------------------------------------------------------
// Core data models
// ---------------------------------------------------------------------------

export interface CloudProject {
  id: string;
  localProjectId: string;
  name: string;
  revision: string;
  ownerId: string;
  createdAt: string;
  updatedAt: string;
  syncStatus: CloudSyncStatus;
  lastSyncedAt: string | null;
  storageContainer: string;
  searchIndexName: string;
  metadata: Record<string, unknown>;
}

export interface CloudArtifact {
  id: string;
  projectId: string;
  artifactType: CloudArtifactType;
  filename: string;
  contentType: string;
  blobUrl: string;
  hash: string;
  sourceRevision: string;
  parsedStatus: CloudParsedStatus;
  indexedStatus: CloudIndexedStatus;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface CloudJob {
  id: string;
  projectId: string;
  jobType: CloudJobType;
  status: CloudJobStatus;
  progress: number; // 0..100
  input: Record<string, unknown>;
  output: Record<string, unknown> | null;
  error: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CloudAIRequest {
  projectId: string;
  revisionId: string | null;
  query: string;
  contextScope: CloudContextScope;
  artifactIds: string[];
  agentType: CloudAgentType;
  requireLiveAi?: boolean;
  options: Record<string, unknown>;
}

export interface RagCitation {
  artifactId: string;
  filename: string;
  snippet: string;
  score: number;
}

// ---------------------------------------------------------------------------
// AI provenance — where an answer actually came from (never silently faked).
// ---------------------------------------------------------------------------

export type AiProvider =
  | "azure_openai"
  | "azure_openai_rag"
  | "azure_foundry"
  | "local_rule_based"
  | "fallback"
  | "mock"
  | "unknown";

export interface AiProvenance {
  provider: AiProvider;
  deploymentName: string | null;
  modelName: string | null;
  apiVersion: string | null;
  liveModelCall: boolean;
  fallbackUsed: boolean;
  fallbackReason: string | null;
  requestId: string | null;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  latencyMs: number;
  ragUsed: boolean;
  searchUsed: boolean;
  groundedSourcesCount: number;
  auditEventId: string | null;
  createdAt: string;
}

export interface RagQueryResult {
  answer: string;
  citations: RagCitation[];
  jobId: string | null;
  usedFallback: boolean;
  aiProvenance?: AiProvenance | null;
}

export interface AgentRunResult {
  agentType: CloudAgentType;
  summary: string;
  findings: string[];
  citations: RagCitation[];
  jobId: string | null;
  aiProvenance?: AiProvenance | null;
}

// ---------------------------------------------------------------------------
// Audit + MCP
// ---------------------------------------------------------------------------

export interface AuditEvent {
  id: string;
  timestamp: string;
  actor: string;
  action: string;
  resourceType: string;
  resourceId: string | null;
  projectId: string | null;
  outcome: "allowed" | "denied" | "error";
  detail: Record<string, unknown>;
}

export interface McpTool {
  name: string;
  description: string;
  category: string;
  requiresApproval: boolean;
  policyGate: string;
}

export interface McpInvokeResult {
  tool: string;
  allowed: boolean;
  policyReason: string;
  jobId: string | null;
  output: Record<string, unknown> | null;
}

// ---------------------------------------------------------------------------
// Health + status
// ---------------------------------------------------------------------------

export type CloudResourceState = "ok" | "degraded" | "unconfigured" | "error" | "unknown";

export interface CloudComponentStatus {
  key: string;
  label: string;
  state: CloudResourceState;
  detail: string;
}

export interface CloudStatus {
  backend: CloudResourceState;
  environment: string;
  version: string;
  authMode: "entra_id" | "dev_token" | "anonymous";
  signedInUser: string | null;
  components: CloudComponentStatus[];
  costGuardrail: {
    enabled: boolean;
    dailyUsdLimit: number | null;
    warningOnly: boolean;
  };
}

export interface CloudHealth {
  status: "ok" | "degraded" | "error";
  version: string;
  time: string;
}

// ---------------------------------------------------------------------------
// Client configuration (local-first, stored in browser only)
// ---------------------------------------------------------------------------

/**
 * Client-side connection settings. NEVER stores Azure keys or client secrets.
 * The optional bearer token is a short-lived user token (e.g. from MSAL) that
 * the backend validates against Entra ID.
 */
export interface CloudConfig {
  /** Master switch. When false the app is fully local-first and offline. */
  enabled: boolean;
  /** Base URL of the Bloomii backend API, e.g. https://bloomii-api.azurewebsites.net */
  backendUrl: string;
  /** Optional owner/tenant identifier used to scope projects. */
  ownerId: string;
  /** Show a cost warning before submitting paid AI/ingestion jobs. */
  costWarningEnabled: boolean;
  /** Refuse silent fallback: require a live Azure model call for AI answers. */
  requireLiveAi: boolean;
  /** Client-side guardrails (mirrored/enforced again on the backend). */
  maxUploadMb: number;
  /** Automatically poll running jobs while the monitor is open. */
  autoPollJobs: boolean;
}

// Optional build-time default backend URL for a deployed frontend. When set
// (via VITE_BLOOMII_API_URL at build), a fresh browser defaults to cloud-on and
// points at this API. A user's saved Cloud Settings always override this.
const ENV_API_URL =
  (typeof import.meta !== "undefined" && (import.meta as ImportMeta).env?.VITE_BLOOMII_API_URL
    ? String((import.meta as ImportMeta).env.VITE_BLOOMII_API_URL)
    : ""
  ).trim();

export const DEFAULT_CLOUD_CONFIG: CloudConfig = {
  enabled: ENV_API_URL.length > 0,
  backendUrl: ENV_API_URL,
  ownerId: "local-owner",
  costWarningEnabled: true,
  requireLiveAi: false,
  maxUploadMb: 25,
  autoPollJobs: true,
};

// ---------------------------------------------------------------------------
// Sync + manifest
// ---------------------------------------------------------------------------

export interface CloudSyncDecision {
  status: CloudSyncStatus;
  localUpdatedAt: string;
  cloudUpdatedAt: string | null;
  lastSyncedAt: string | null;
  /** Human-readable recommendation, e.g. "Push local changes" or "Manual merge required". */
  recommendation: string;
  /** True only when both sides changed since the last sync. */
  requiresManualMerge: boolean;
}

export interface CloudManifestArtifact {
  artifactType: CloudArtifactType;
  filename: string;
  contentType: string;
  hash: string;
  sizeBytes: number;
  sourceRevision: string;
}

/**
 * A portable description of what WOULD be uploaded for a project. Generated
 * locally so the user can review before any network call. Contains no secrets.
 */
export interface CloudManifest {
  generatedAt: string;
  localProjectId: string;
  name: string;
  revision: string;
  ownerId: string;
  schemaVersion: number;
  artifacts: CloudManifestArtifact[];
  totalArtifacts: number;
  totalSizeBytes: number;
  disclaimer: string;
}

/** Result of a client cloud call — never throws for expected failures. */
export type CloudResult<T> =
  | { ok: true; value: T }
  | { ok: false; error: CloudError };

export interface CloudError {
  kind:
    | "disabled" // cloud not enabled in settings
    | "not_configured" // no backend URL
    | "network" // fetch failed / timeout
    | "http" // non-2xx response
    | "unauthorized"
    | "rate_limited"
    | "server"
    | "unknown";
  message: string;
  status?: number;
  retryable: boolean;
}
