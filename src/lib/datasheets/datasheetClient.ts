/**
 * Datasheet Intelligence — HTTP client.
 *
 * Reuses the cloud connection settings (`CloudConfig`) and never-throws
 * `CloudResult` contract. No Azure secrets in the frontend.
 */

import type { CloudConfig, CloudError, CloudResult, TokenProvider } from "@/lib/cloud";
import type {
  ApplyRequest,
  ApplyResponse,
  ComponentRole,
  DatasheetDocument,
  ExtractedComponentSpec,
  ParseResult,
  VerifyRequest,
} from "./datasheetTypes";

export interface DatasheetClientOptions {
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

export class DatasheetClient {
  private readonly config: CloudConfig;
  private readonly tokenProvider?: TokenProvider;
  private readonly fetchImpl: typeof fetch;
  private readonly maxRetries: number;
  private readonly timeoutMs: number;

  constructor(opts: DatasheetClientOptions) {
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
      if (attempt < this.maxRetries) await delay(Math.min(2000, 200 * 2 ** (attempt - 1)) + Math.floor(Math.random() * 100));
    }
    return fail(lastError);
  }

  uploadDatasheet(
    file: Blob,
    meta: { projectId: string; filename: string; componentRole?: ComponentRole; candidateComponentId?: string; manufacturer?: string; partNumber?: string; revisionId?: string; autoProcess?: boolean },
  ): Promise<CloudResult<DatasheetDocument>> {
    const form = new FormData();
    form.append("file", file, meta.filename);
    form.append("project_id", meta.projectId);
    form.append("component_role", meta.componentRole ?? "unknown");
    form.append("candidate_component_id", meta.candidateComponentId ?? "");
    form.append("manufacturer", meta.manufacturer ?? "");
    form.append("part_number", meta.partNumber ?? "");
    form.append("revision_id", meta.revisionId ?? "");
    form.append("auto_process", String(meta.autoProcess ?? true));
    return this.request<DatasheetDocument>("POST", "/datasheets/upload", form, true);
  }

  parse(docId: string): Promise<CloudResult<ParseResult>> {
    return this.request<ParseResult>("POST", `/datasheets/${encodeURIComponent(docId)}/parse`);
  }

  extract(docId: string): Promise<CloudResult<ExtractedComponentSpec>> {
    return this.request<ExtractedComponentSpec>("POST", `/datasheets/${encodeURIComponent(docId)}/extract`);
  }

  list(projectId: string): Promise<CloudResult<DatasheetDocument[]>> {
    return this.request<DatasheetDocument[]>("GET", `/datasheets?project_id=${encodeURIComponent(projectId)}`);
  }

  extractions(docId: string): Promise<CloudResult<ExtractedComponentSpec[]>> {
    return this.request<ExtractedComponentSpec[]>("GET", `/datasheets/${encodeURIComponent(docId)}/extractions`);
  }

  verify(docId: string, req: VerifyRequest): Promise<CloudResult<ExtractedComponentSpec>> {
    return this.request<ExtractedComponentSpec>("POST", `/datasheets/${encodeURIComponent(docId)}/verify`, req);
  }

  apply(docId: string, req: ApplyRequest): Promise<CloudResult<ApplyResponse>> {
    return this.request<ApplyResponse>("POST", `/datasheets/${encodeURIComponent(docId)}/apply`, req);
  }
}

export function createDatasheetClient(opts: DatasheetClientOptions): DatasheetClient {
  return new DatasheetClient(opts);
}
