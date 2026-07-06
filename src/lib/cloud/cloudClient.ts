/**
 * Cloud backbone — HTTP client for the Bloomii backend API.
 *
 * Design rules:
 *  - Local-first: every method returns a `CloudResult` and NEVER throws for
 *    expected offline / not-configured / HTTP errors.
 *  - No secrets in the frontend. Auth is an injectable token provider that
 *    returns a short-lived user bearer token (e.g. from MSAL). If none is
 *    provided the backend may run in dev-token / anonymous mode.
 *  - Transient failures (network, 429, 5xx) are retried with backoff.
 *  - All paid work (AI, ingestion) happens on the backend, never here.
 */

import type {
  AgentRunResult,
  AiProvenance,
  AuditEvent,
  CloudAIRequest,
  CloudArtifact,
  CloudArtifactType,
  CloudConfig,
  CloudError,
  CloudHealth,
  CloudJob,
  CloudProject,
  CloudResult,
  CloudStatus,
  McpInvokeResult,
  McpTool,
  RagQueryResult,
} from "./cloudTypes";

/** Returns a bearer token (without the "Bearer " prefix) or null for anon/dev. */
export type TokenProvider = () => Promise<string | null> | string | null;

export interface CloudClientOptions {
  config: CloudConfig;
  tokenProvider?: TokenProvider;
  /** Injectable for tests. Defaults to global fetch. */
  fetchImpl?: typeof fetch;
  /** Max attempts for transient failures (default 3). */
  maxRetries?: number;
  /** Per-request timeout in ms (default 30000). */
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

export class CloudClient {
  private readonly config: CloudConfig;
  private readonly tokenProvider?: TokenProvider;
  private readonly fetchImpl: typeof fetch;
  private readonly maxRetries: number;
  private readonly timeoutMs: number;

  constructor(opts: CloudClientOptions) {
    this.config = opts.config;
    this.tokenProvider = opts.tokenProvider;
    // Bind to preserve `this` for the global fetch.
    this.fetchImpl = opts.fetchImpl ?? ((...args) => fetch(...args));
    this.maxRetries = Math.max(1, opts.maxRetries ?? 3);
    this.timeoutMs = opts.timeoutMs ?? 30000;
  }

  // --------------------------------------------------------------- guards ---

  private baseUrl(): string {
    return this.config.backendUrl.replace(/\/+$/, "");
  }

  private preflight<T>(): CloudResult<T> | null {
    if (!this.config.enabled) {
      return fail({ kind: "disabled", message: "Cloud features are turned off in settings.", retryable: false });
    }
    if (!this.config.backendUrl.trim()) {
      return fail({ kind: "not_configured", message: "No backend URL configured.", retryable: false });
    }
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

  // -------------------------------------------------------------- request ---

  private async request<T>(
    method: string,
    path: string,
    body?: unknown,
    isForm = false,
  ): Promise<CloudResult<T>> {
    const guard = this.preflight<T>();
    if (guard) return guard;

    const url = `${this.baseUrl()}${path}`;
    let lastError: CloudError = { kind: "unknown", message: "Request failed", retryable: false };

    for (let attempt = 1; attempt <= this.maxRetries; attempt++) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), this.timeoutMs);
      try {
        const headers: Record<string, string> = {
          Accept: "application/json",
          ...(await this.authHeader()),
        };
        if (body !== undefined && !isForm) headers["Content-Type"] = "application/json";

        const res = await this.fetchImpl(url, {
          method,
          headers,
          body: body === undefined ? undefined : isForm ? (body as FormData) : JSON.stringify(body),
          signal: controller.signal,
        });
        clearTimeout(timer);

        if (res.ok) {
          if (res.status === 204) return ok(undefined as T);
          const text = await res.text();
          const value = (text ? JSON.parse(text) : undefined) as T;
          return ok(value);
        }

        const kind = classifyStatus(res.status);
        const retryable = RETRYABLE_STATUS.has(res.status);
        lastError = {
          kind,
          message: `${res.status} ${res.statusText}`.trim(),
          status: res.status,
          retryable,
        };
        if (!retryable) return fail(lastError);
      } catch (err) {
        clearTimeout(timer);
        const aborted = err instanceof DOMException && err.name === "AbortError";
        lastError = {
          kind: "network",
          message: aborted ? "Request timed out." : err instanceof Error ? err.message : "Network error.",
          retryable: true,
        };
      }

      if (attempt < this.maxRetries) {
        // Exponential backoff with jitter.
        await delay(Math.min(2000, 200 * 2 ** (attempt - 1)) + Math.floor(Math.random() * 100));
      }
    }
    return fail(lastError);
  }

  // ---------------------------------------------------------------- health --

  health(): Promise<CloudResult<CloudHealth>> {
    return this.request<CloudHealth>("GET", "/health");
  }

  status(): Promise<CloudResult<CloudStatus>> {
    return this.request<CloudStatus>("GET", "/cloud/status");
  }

  // -------------------------------------------------------------- projects --

  syncProject(payload: {
    localProjectId: string;
    name: string;
    revision: string;
    ownerId: string;
    schemaVersion: number;
    localUpdatedAt: string;
    metadata?: Record<string, unknown>;
  }): Promise<CloudResult<CloudProject>> {
    return this.request<CloudProject>("POST", "/projects/sync", payload);
  }

  getProject(projectId: string): Promise<CloudResult<CloudProject>> {
    return this.request<CloudProject>("GET", `/projects/${encodeURIComponent(projectId)}`);
  }

  listArtifacts(projectId: string): Promise<CloudResult<CloudArtifact[]>> {
    return this.request<CloudArtifact[]>("GET", `/projects/${encodeURIComponent(projectId)}/artifacts`);
  }

  uploadArtifact(
    projectId: string,
    file: Blob,
    meta: { filename: string; artifactType: CloudArtifactType; sourceRevision: string },
  ): Promise<CloudResult<CloudArtifact>> {
    const form = new FormData();
    form.append("file", file, meta.filename);
    form.append("artifact_type", meta.artifactType);
    form.append("source_revision", meta.sourceRevision);
    return this.request<CloudArtifact>("POST", `/projects/${encodeURIComponent(projectId)}/artifacts`, form, true);
  }

  ingestProject(projectId: string, artifactIds: string[]): Promise<CloudResult<CloudJob>> {
    return this.request<CloudJob>("POST", `/projects/${encodeURIComponent(projectId)}/ingest`, {
      artifactIds,
    });
  }

  // ------------------------------------------------------------------ jobs --

  getJob(jobId: string): Promise<CloudResult<CloudJob>> {
    return this.request<CloudJob>("GET", `/jobs/${encodeURIComponent(jobId)}`);
  }

  // -------------------------------------------------------------------- ai --

  ragQuery(req: CloudAIRequest): Promise<CloudResult<RagQueryResult>> {
    return this.request<RagQueryResult>("POST", "/ai/rag/query", req);
  }

  /** Probe the live AI path and return honest provenance. */
  verifyAi(requireLive = false): Promise<CloudResult<AiProvenance>> {
    return this.request<AiProvenance>("GET", `/ai/verify?requireLive=${requireLive ? "true" : "false"}`);
  }

  runAgent(req: CloudAIRequest): Promise<CloudResult<AgentRunResult>> {
    return this.request<AgentRunResult>("POST", "/ai/agents/run", req);
  }

  designReview(req: CloudAIRequest): Promise<CloudResult<AgentRunResult>> {
    return this.request<AgentRunResult>("POST", "/ai/design-review", req);
  }

  componentResearch(req: CloudAIRequest): Promise<CloudResult<AgentRunResult>> {
    return this.request<AgentRunResult>("POST", "/ai/component-research", req);
  }

  datasheetAnalyze(req: CloudAIRequest): Promise<CloudResult<AgentRunResult>> {
    return this.request<AgentRunResult>("POST", "/ai/datasheet-analyze", req);
  }

  expertFeedbackAnalyze(req: CloudAIRequest): Promise<CloudResult<AgentRunResult>> {
    return this.request<AgentRunResult>("POST", "/ai/expert-feedback-analyze", req);
  }

  // ----------------------------------------------------------------- mcp ----

  listMcpTools(): Promise<CloudResult<McpTool[]>> {
    return this.request<McpTool[]>("POST", "/mcp/tools/list", {});
  }

  invokeMcpTool(tool: string, args: Record<string, unknown>, projectId: string): Promise<CloudResult<McpInvokeResult>> {
    return this.request<McpInvokeResult>("POST", "/mcp/tools/invoke", { tool, args, projectId });
  }

  // --------------------------------------------------------------- audit ----

  listAuditEvents(projectId?: string): Promise<CloudResult<AuditEvent[]>> {
    const q = projectId ? `?project_id=${encodeURIComponent(projectId)}` : "";
    return this.request<AuditEvent[]>("GET", `/audit/events${q}`);
  }
}

/** Convenience factory. */
export function createCloudClient(opts: CloudClientOptions): CloudClient {
  return new CloudClient(opts);
}
