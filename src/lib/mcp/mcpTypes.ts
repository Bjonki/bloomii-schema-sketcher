/**
 * Secure MCP Gateway — shared types.
 *
 * Mirrors backend `backend/app/mcp/mcp_types.py`. A controlled gateway between
 * Bloomii's hardware agents and external MCP servers. DEFAULT DENY; every call
 * is policy-gated + audited; tool outputs are sanitized. Hardware-only scope.
 */

export type ServerType =
  | "azure"
  | "github"
  | "filesystem"
  | "git"
  | "fetch"
  | "postgres"
  | "browser"
  | "kicad"
  | "custom_bloomii"
  | "other";

export type Transport = "stdio" | "http" | "sse" | "websocket";
export type DefaultPermission = "disabled" | "read_only" | "request_approval" | "allowed";
export type ToolPermission = "disabled" | "read_only" | "requires_approval" | "allowed";
export type RequestedBy = "user" | "agent" | "system";
export type ApprovalStatus = "not_required" | "pending" | "approved" | "rejected";
export type InvocationStatus = "queued" | "running" | "succeeded" | "failed" | "blocked_by_policy" | "timed_out";
export type RiskLevel = "low" | "medium" | "high" | "critical";
export type AuditLevel = "minimal" | "full";

export interface RateLimit {
  maxPerMinute: number;
}

export interface McpServerConfig {
  id: string;
  name: string;
  serverType: ServerType;
  transport: Transport;
  command: string;
  args: string[];
  endpoint: string;
  enabled: boolean;
  defaultPermission: DefaultPermission;
  allowedTools: string[];
  blockedTools: string[];
  environmentSecretsRefs: string[];
  allowedDomains: string[];
  allowedRoots: string[];
  timeoutMs: number;
  rateLimit: RateLimit;
  community: boolean;
  notes: string;
  createdAt: string;
}

export interface McpToolDescriptor {
  name: string;
  description: string;
  readOnly: boolean;
  writeOperation: boolean;
  category: string;
}

export interface McpToolPolicy {
  id: string;
  serverId: string;
  toolName: string;
  permission: ToolPermission;
  allowedScopes: string[];
  blockedArguments: string[];
  maxResultSize: number;
  requiresUserConfirmation: boolean;
  auditLevel: AuditLevel;
  notes: string;
}

export interface McpInvocation {
  id: string;
  projectId: string;
  serverId: string;
  serverName: string;
  toolName: string;
  arguments: Record<string, unknown>;
  reason: string;
  requestedBy: RequestedBy;
  approvalStatus: ApprovalStatus;
  status: InvocationStatus;
  riskLevel: RiskLevel;
  resultSummary: string;
  fullResultRef: string;
  policyReason: string;
  auditEventId: string;
  createdAt: string;
  updatedAt: string;
}

export interface McpAuditEvent {
  id: string;
  timestamp: string;
  userId: string;
  projectId: string;
  serverId: string;
  serverName: string;
  toolName: string;
  argumentsHash: string;
  requestedBy: RequestedBy;
  approvalStatus: ApprovalStatus;
  status: InvocationStatus;
  resultSize: number;
  riskLevel: RiskLevel;
  notes: string;
}

export interface InvokeRequest {
  projectId: string;
  serverId: string;
  toolName: string;
  arguments: Record<string, unknown>;
  reason?: string;
  requestedBy?: RequestedBy;
  projectContext?: Record<string, unknown>;
}

export interface ServerCreateRequest {
  name: string;
  serverType: ServerType;
  transport: Transport;
  command?: string;
  args?: string[];
  endpoint?: string;
  notes?: string;
}

export interface ServerPatchRequest {
  enabled?: boolean;
  defaultPermission?: DefaultPermission;
  allowedTools?: string[];
  blockedTools?: string[];
  allowedDomains?: string[];
  allowedRoots?: string[];
  timeoutMs?: number;
  notes?: string;
}

export interface PolicyPatchRequest {
  permission?: ToolPermission;
  allowedScopes?: string[];
  blockedArguments?: string[];
  maxResultSize?: number;
  requiresUserConfirmation?: boolean;
  auditLevel?: AuditLevel;
  notes?: string;
}

export const SERVER_TYPE_LABELS: Record<ServerType, string> = {
  azure: "Azure MCP Server",
  github: "GitHub MCP Server",
  filesystem: "Filesystem MCP Server",
  git: "Git MCP Server",
  fetch: "Fetch/Web MCP Server",
  postgres: "PostgreSQL MCP Server",
  browser: "Browser/Playwright MCP Server",
  kicad: "KiCad/EDA MCP Server",
  custom_bloomii: "Custom Bloomii Hardware MCP Server",
  other: "Other MCP Server",
};

export const PERMISSION_LABELS: Record<ToolPermission, string> = {
  disabled: "Disabled",
  read_only: "Read only",
  requires_approval: "Requires approval",
  allowed: "Allowed",
};

export const RISK_LABELS: Record<RiskLevel, string> = { low: "Low", medium: "Medium", high: "High", critical: "Critical" };

export const SERVER_TYPE_OPTIONS: { value: ServerType; label: string }[] = (
  Object.keys(SERVER_TYPE_LABELS) as ServerType[]
).map((v) => ({ value: v, label: SERVER_TYPE_LABELS[v] }));

export const TOOL_PERMISSION_OPTIONS: { value: ToolPermission; label: string }[] = (
  Object.keys(PERMISSION_LABELS) as ToolPermission[]
).map((v) => ({ value: v, label: PERMISSION_LABELS[v] }));
