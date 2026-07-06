/**
 * Agent Orchestrator — HTTP client.
 *
 * Reuses the cloud connection settings (`CloudConfig`) and never-throws
 * `CloudResult` contract. No Azure secrets in the frontend. Transient failures
 * are retried with backoff.
 */

import type { CloudConfig, CloudError, CloudResult, TokenProvider } from "@/lib/cloud";
import type { AgentCatalog, AgentRun, AgentRunRequest, AskRequest, AskResponse } from "./agentTypes";

export interface AgentClientOptions {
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

export class AgentClient {
  private readonly config: CloudConfig;
  private readonly tokenProvider?: TokenProvider;
  private readonly fetchImpl: typeof fetch;
  private readonly maxRetries: number;
  private readonly timeoutMs: number;

  constructor(opts: AgentClientOptions) {
    this.config = opts.config;
    this.tokenProvider = opts.tokenProvider;
    this.fetchImpl = opts.fetchImpl ?? ((...args) => fetch(...args));
    this.maxRetries = Math.max(1, opts.maxRetries ?? 3);
    this.timeoutMs = opts.timeoutMs ?? 60000;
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
        const res = await this.fetchImpl(url, {
          method,
          headers,
          body: body === undefined ? undefined : JSON.stringify(body),
          signal: controller.signal,
        });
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

  catalog(): Promise<CloudResult<AgentCatalog>> {
    return this.request<AgentCatalog>("GET", "/agents/catalog");
  }

  run(req: AgentRunRequest): Promise<CloudResult<AgentRun>> {
    return this.request<AgentRun>("POST", "/agents/run", req);
  }

  /** Primary conversational assistant: classify intent, route, and answer. */
  ask(req: AskRequest): Promise<CloudResult<AskResponse>> {
    return this.request<AskResponse>("POST", "/agents/ask", req);
  }

  listRuns(projectId: string): Promise<CloudResult<AgentRun[]>> {
    return this.request<AgentRun[]>("GET", `/agents/runs?project_id=${encodeURIComponent(projectId)}`);
  }

  getRun(runId: string): Promise<CloudResult<AgentRun>> {
    return this.request<AgentRun>("GET", `/agents/runs/${encodeURIComponent(runId)}`);
  }

  approveAction(runId: string, actionId: string, note = ""): Promise<CloudResult<AgentRun>> {
    return this.request<AgentRun>("POST", `/agents/runs/${encodeURIComponent(runId)}/actions/${encodeURIComponent(actionId)}/approve`, { note });
  }

  rejectAction(runId: string, actionId: string, note = ""): Promise<CloudResult<AgentRun>> {
    return this.request<AgentRun>("POST", `/agents/runs/${encodeURIComponent(runId)}/actions/${encodeURIComponent(actionId)}/reject`, { note });
  }

  exportRun(runId: string): Promise<CloudResult<{ filename: string; content: string }>> {
    return this.request("POST", `/agents/runs/${encodeURIComponent(runId)}/export`);
  }
}

export function createAgentClient(opts: AgentClientOptions): AgentClient {
  return new AgentClient(opts);
}
