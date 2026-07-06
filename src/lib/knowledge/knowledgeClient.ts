/**
 * Hardware Knowledge Lake — HTTP client.
 *
 * Reuses the cloud connection settings (`CloudConfig`) and the never-throws
 * `CloudResult` contract. No Azure secrets in the frontend; auth is an optional
 * short-lived user bearer token. Transient failures are retried with backoff.
 */

import type { CloudConfig, CloudError, CloudResult, TokenProvider } from "@/lib/cloud";
import type {
  IngestResult,
  KnowledgeArtifact,
  KnowledgeArtifactType,
  KnowledgeChunk,
  KnowledgeIndexStatus,
  RagAnswer,
  RagQuery,
  SearchRequest,
  SearchResponse,
} from "./knowledgeTypes";

export interface KnowledgeClientOptions {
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

export class KnowledgeClient {
  private readonly config: CloudConfig;
  private readonly tokenProvider?: TokenProvider;
  private readonly fetchImpl: typeof fetch;
  private readonly maxRetries: number;
  private readonly timeoutMs: number;

  constructor(opts: KnowledgeClientOptions) {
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

  private async request<T>(method: string, path: string, body?: unknown, isForm = false): Promise<CloudResult<T>> {
    const guard = this.preflight<T>();
    if (guard) return guard;

    const url = `${this.baseUrl()}${path}`;
    let lastError: CloudError = { kind: "unknown", message: "Request failed", retryable: false };

    for (let attempt = 1; attempt <= this.maxRetries; attempt++) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), this.timeoutMs);
      try {
        const headers: Record<string, string> = { Accept: "application/json", ...(await this.authHeader()) };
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
      if (attempt < this.maxRetries) {
        await delay(Math.min(2000, 200 * 2 ** (attempt - 1)) + Math.floor(Math.random() * 100));
      }
    }
    return fail(lastError);
  }

  // ------------------------------------------------------------- artifacts --
  uploadArtifact(
    file: Blob,
    meta: {
      projectId: string;
      filename: string;
      artifactType: KnowledgeArtifactType;
      source?: string;
      revisionId?: string;
      tags?: string[];
      autoIngest?: boolean;
    },
  ): Promise<CloudResult<KnowledgeArtifact>> {
    const form = new FormData();
    form.append("file", file, meta.filename);
    form.append("project_id", meta.projectId);
    form.append("artifact_type", meta.artifactType);
    form.append("source", meta.source ?? "uploaded");
    form.append("revision_id", meta.revisionId ?? "");
    form.append("tags", (meta.tags ?? []).join(","));
    form.append("auto_ingest", String(meta.autoIngest ?? true));
    return this.request<KnowledgeArtifact>("POST", "/knowledge/artifacts/upload", form, true);
  }

  ingestArtifact(artifactId: string): Promise<CloudResult<IngestResult>> {
    return this.request<IngestResult>("POST", `/knowledge/artifacts/${encodeURIComponent(artifactId)}/ingest`);
  }

  listArtifacts(projectId: string): Promise<CloudResult<KnowledgeArtifact[]>> {
    return this.request<KnowledgeArtifact[]>("GET", `/knowledge/artifacts?project_id=${encodeURIComponent(projectId)}`);
  }

  getArtifact(artifactId: string): Promise<CloudResult<KnowledgeArtifact>> {
    return this.request<KnowledgeArtifact>("GET", `/knowledge/artifacts/${encodeURIComponent(artifactId)}`);
  }

  getChunks(artifactId: string): Promise<CloudResult<KnowledgeChunk[]>> {
    return this.request<KnowledgeChunk[]>("GET", `/knowledge/artifacts/${encodeURIComponent(artifactId)}/chunks`);
  }

  deleteArtifact(artifactId: string): Promise<CloudResult<{ deleted: boolean; artifactId: string }>> {
    return this.request("DELETE", `/knowledge/artifacts/${encodeURIComponent(artifactId)}`);
  }

  // ---------------------------------------------------------- search / rag --
  search(req: SearchRequest): Promise<CloudResult<SearchResponse>> {
    return this.request<SearchResponse>("POST", "/knowledge/search", req);
  }

  ragQuery(query: RagQuery): Promise<CloudResult<RagAnswer>> {
    return this.request<RagAnswer>("POST", "/knowledge/rag/query", query);
  }

  reindex(projectId: string): Promise<CloudResult<IngestResult[]>> {
    return this.request<IngestResult[]>("POST", `/knowledge/reindex?project_id=${encodeURIComponent(projectId)}`);
  }

  indexStatus(projectId: string): Promise<CloudResult<KnowledgeIndexStatus>> {
    return this.request<KnowledgeIndexStatus>("GET", `/knowledge/index/status?project_id=${encodeURIComponent(projectId)}`);
  }
}

export function createKnowledgeClient(opts: KnowledgeClientOptions): KnowledgeClient {
  return new KnowledgeClient(opts);
}
