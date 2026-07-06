/**
 * Secure MCP Gateway — HTTP client.
 *
 * Reuses the cloud connection settings (`CloudConfig`) and never-throws
 * `CloudResult` contract. No Azure secrets in the frontend.
 */

import type { CloudConfig, CloudError, CloudResult, TokenProvider } from "@/lib/cloud";
import type {
  InvokeRequest,
  McpAuditEvent,
  McpInvocation,
  McpServerConfig,
  McpToolDescriptor,
  McpToolPolicy,
  PolicyPatchRequest,
  ServerCreateRequest,
  ServerPatchRequest,
} from "./mcpTypes";

export interface McpClientOptions {
  config: CloudConfig;
  tokenProvider?: TokenProvider;
  fetchImpl?: typeof fetch;
  maxRetries?: number;
  timeoutMs?: number;
}

const RETRYABLE_STATUS = new Set([408, 429, 500, 502, 503, 504]);

function ok<T>(value: T): CloudResult<T> {
  return { ok: true, value };
}
function fail<T>(error: CloudError): CloudResult<T> {
  return { ok: false, error };
}
function classifyStatus(status: number): CloudError["kind"] {
  if (status === 401 || status === 403) return "unauthorized";
  if (status === 429) return "rate_limited";
  if (status >= 500) return "server";
  return "http";
}
function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export class McpClient {
  private readonly config: CloudConfig;
  private readonly tokenProvider?: TokenProvider;
  private readonly fetchImpl: typeof fetch;
  private readonly maxRetries: number;
  private readonly timeoutMs: number;

  constructor(opts: McpClientOptions) {
    this.config = opts.config;
    this.tokenProvider = opts.tokenProvider;
    this.fetchImpl = opts.fetchImpl ?? ((...args) => fetch(...args));
    this.maxRetries = Math.max(1, opts.maxRetries ?? 3);
    this.timeoutMs = opts.timeoutMs ?? 45000;
  }

  private baseUrl(): string {
    return this.config.backendUrl.replace(/\/+$/, "");
  }

  private preflight<T>(): CloudResult<T> | null {
    if (!this.config.enabled) return fail({ kind: "disabled", message: "Cloud features are turned off in settings.", retryable: false });
    if (!this.config.backendUrl.trim()) return fail({ kind: "not_configured", message: "No backend URL configured.", retryable: false });
    return null;
  }

  private async authHeader(): Promise<Record<string, string>> {
    if (!this.tokenProvider) return {};
    try {
      const token = await this.tokenProvider();
      return token ? { Authorization: `Bearer ${token}` } : {};
    } catch {
      return {};
    }
  }

  private async request<T>(method: string, path: string, body?: unknown): Promise<CloudResult<T>> {
    const guard = this.preflight<T>();
    if (guard) return guard;
    const url = `${this.baseUrl()}${path}`;
    let lastError: CloudError = { kind: "unknown", message: "Request failed", retryable: false };

    for (let attempt = 1; attempt <= this.maxRetries; attempt++) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), this.timeoutMs);
      try {
        const headers: Record<string, string> = { Accept: "application/json", ...(await this.authHeader()) };
        if (body !== undefined) headers["Content-Type"] = "application/json";
        const res = await this.fetchImpl(url, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), signal: controller.signal });
        clearTimeout(timer);
        if (res.ok) {
          if (res.status === 204) return ok(undefined as T);
          const text = await res.text();
          return ok((text ? JSON.parse(text) : undefined) as T);
        }
        const retryable = RETRYABLE_STATUS.has(res.status);
        lastError = { kind: classifyStatus(res.status), message: `${res.status} ${res.statusText}`.trim(), status: res.status, retryable };
        if (!retryable) return fail(lastError);
      } catch (err) {
        clearTimeout(timer);
        const aborted = err instanceof DOMException && err.name === "AbortError";
        lastError = { kind: "network", message: aborted ? "Request timed out." : err instanceof Error ? err.message : "Network error.", retryable: true };
      }
      if (attempt < this.maxRetries) await delay(Math.min(2000, 200 * 2 ** (attempt - 1)) + Math.floor(Math.random() * 100));
    }
    return fail(lastError);
  }

  listServers(): Promise<CloudResult<McpServerConfig[]>> {
    return this.request<McpServerConfig[]>("GET", "/mcp/servers");
  }
  createServer(req: ServerCreateRequest): Promise<CloudResult<McpServerConfig>> {
    return this.request<McpServerConfig>("POST", "/mcp/servers", req);
  }
  patchServer(id: string, req: ServerPatchRequest): Promise<CloudResult<McpServerConfig>> {
    return this.request<McpServerConfig>("PATCH", `/mcp/servers/${encodeURIComponent(id)}`, req);
  }
  getServerTools(id: string): Promise<CloudResult<McpToolDescriptor[]>> {
    return this.request<McpToolDescriptor[]>("GET", `/mcp/servers/${encodeURIComponent(id)}/tools`);
  }
  invoke(req: InvokeRequest): Promise<CloudResult<McpInvocation>> {
    return this.request<McpInvocation>("POST", "/mcp/invoke", req);
  }
  listInvocations(projectId?: string): Promise<CloudResult<McpInvocation[]>> {
    const q = projectId ? `?project_id=${encodeURIComponent(projectId)}` : "";
    return this.request<McpInvocation[]>("GET", `/mcp/invocations${q}`);
  }
  approve(invId: string, note = ""): Promise<CloudResult<McpInvocation>> {
    return this.request<McpInvocation>("POST", `/mcp/invocations/${encodeURIComponent(invId)}/approve`, { note });
  }
  reject(invId: string, note = ""): Promise<CloudResult<McpInvocation>> {
    return this.request<McpInvocation>("POST", `/mcp/invocations/${encodeURIComponent(invId)}/reject`, { note });
  }
  audit(filters: { projectId?: string; serverId?: string; toolName?: string; status?: string } = {}): Promise<CloudResult<McpAuditEvent[]>> {
    const params = new URLSearchParams();
    if (filters.projectId) params.set("project_id", filters.projectId);
    if (filters.serverId) params.set("server_id", filters.serverId);
    if (filters.toolName) params.set("tool_name", filters.toolName);
    if (filters.status) params.set("status", filters.status);
    const q = params.toString();
    return this.request<McpAuditEvent[]>("GET", `/mcp/audit${q ? `?${q}` : ""}`);
  }
  listPolicies(serverId?: string): Promise<CloudResult<McpToolPolicy[]>> {
    const q = serverId ? `?server_id=${encodeURIComponent(serverId)}` : "";
    return this.request<McpToolPolicy[]>("GET", `/mcp/policies${q}`);
  }
  patchPolicy(id: string, req: PolicyPatchRequest): Promise<CloudResult<McpToolPolicy>> {
    return this.request<McpToolPolicy>("PATCH", `/mcp/policies/${encodeURIComponent(id)}`, req);
  }
}

export function createMcpClient(opts: McpClientOptions): McpClient {
  return new McpClient(opts);
}
