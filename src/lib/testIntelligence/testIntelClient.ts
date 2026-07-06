/**
 * Test Intelligence — HTTP client.
 *
 * Reuses the cloud connection settings (`CloudConfig`) and never-throws
 * `CloudResult` contract. No Azure secrets in the frontend.
 */

import type { CloudConfig, CloudError, CloudResult, TokenProvider } from "@/lib/cloud";
import type {
  AnalysisResult,
  Anomaly,
  ChartSeries,
  DatasetType,
  SignalAnalysis,
  TestDataset,
  TestIntelligenceReport,
} from "./testIntelTypes";

export interface TestIntelClientOptions {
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

export class TestIntelClient {
  private readonly config: CloudConfig;
  private readonly tokenProvider?: TokenProvider;
  private readonly fetchImpl: typeof fetch;
  private readonly maxRetries: number;
  private readonly timeoutMs: number;

  constructor(opts: TestIntelClientOptions) {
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
        const res = await this.fetchImpl(url, { method, headers, body: body === undefined ? undefined : isForm ? (body as FormData) : JSON.stringify(body), signal: controller.signal });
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

  uploadDataset(file: Blob, meta: { projectId: string; filename: string; deviceId?: string; revisionId?: string; datasetType: DatasetType }): Promise<CloudResult<TestDataset>> {
    const form = new FormData();
    form.append("file", file, meta.filename);
    form.append("project_id", meta.projectId);
    form.append("device_id", meta.deviceId ?? "");
    form.append("revision_id", meta.revisionId ?? "");
    form.append("dataset_type", meta.datasetType);
    return this.request<TestDataset>("POST", "/test-intel/upload", form, true);
  }

  analyze(dsId: string): Promise<CloudResult<AnalysisResult>> {
    return this.request<AnalysisResult>("POST", `/test-intel/datasets/${encodeURIComponent(dsId)}/analyze`);
  }
  list(projectId: string): Promise<CloudResult<TestDataset[]>> {
    return this.request<TestDataset[]>("GET", `/test-intel/datasets?project_id=${encodeURIComponent(projectId)}`);
  }
  getAnalysis(dsId: string): Promise<CloudResult<AnalysisResult>> {
    return this.request<AnalysisResult>("GET", `/test-intel/datasets/${encodeURIComponent(dsId)}/analysis`);
  }
  getSignals(dsId: string): Promise<CloudResult<SignalAnalysis[]>> {
    return this.request<SignalAnalysis[]>("GET", `/test-intel/datasets/${encodeURIComponent(dsId)}/signals`);
  }
  getAnomalies(dsId: string): Promise<CloudResult<Anomaly[]>> {
    return this.request<Anomaly[]>("GET", `/test-intel/datasets/${encodeURIComponent(dsId)}/anomalies`);
  }
  getCharts(dsId: string): Promise<CloudResult<ChartSeries[]>> {
    return this.request<ChartSeries[]>("GET", `/test-intel/datasets/${encodeURIComponent(dsId)}/charts`);
  }
  makeReport(dsId: string, projectContext: Record<string, unknown>): Promise<CloudResult<TestIntelligenceReport>> {
    return this.request<TestIntelligenceReport>("POST", `/test-intel/datasets/${encodeURIComponent(dsId)}/report`, { projectContext });
  }
  getReport(dsId: string): Promise<CloudResult<TestIntelligenceReport>> {
    return this.request<TestIntelligenceReport>("GET", `/test-intel/datasets/${encodeURIComponent(dsId)}/report`);
  }
}

export function createTestIntelClient(opts: TestIntelClientOptions): TestIntelClient {
  return new TestIntelClient(opts);
}
