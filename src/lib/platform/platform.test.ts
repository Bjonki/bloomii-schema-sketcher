import { describe, expect, it } from "vitest";
import type { CloudStatus } from "@/lib/cloud";
import type { McpAuditEvent, McpInvocation } from "@/lib/mcp";
import {
  buildFullCloudExecutionPack,
  computePlatformReadiness,
  mcpInvocationToJob,
  resourceStateToReadiness,
  summarizeMcpAudit,
  type AiSuggestion,
  type LocalPlatformSignals,
} from "./index";

const NOW = "2026-07-06T00:00:00.000Z";

const signals: LocalPlatformSignals = {
  hasProject: true,
  activeModules: 6,
  datasheetRefs: 3,
  feedbackDocs: 2,
  testLogs: 1,
  firmwareReady: true,
  manufacturingPackReady: true,
  fmeaCount: 8,
  traceabilityGaps: 2,
  testGaps: 4,
  topFmea: { code: "FMEA-PWR-001", failureMode: "Brownout reset" },
  openExpertFeedback: 3,
};

function fullStatus(overrides: Partial<CloudStatus> = {}): CloudStatus {
  return {
    backend: "ok",
    environment: "prod",
    version: "1.0.0",
    authMode: "entra_id",
    signedInUser: "eng@bloomii.dev",
    components: [
      { key: "storage", label: "Blob", state: "ok", detail: "container" },
      { key: "database", label: "DB", state: "ok", detail: "configured" },
      { key: "search", label: "Search", state: "ok", detail: "idx" },
      { key: "openai", label: "OpenAI", state: "ok", detail: "gpt-4o" },
      { key: "document_intelligence", label: "DocIntel", state: "ok", detail: "pdf" },
      { key: "keyvault", label: "KV", state: "ok", detail: "MI" },
      { key: "queue", label: "Queue", state: "ok", detail: "sb" },
      { key: "signalr", label: "SignalR", state: "unconfigured", detail: "optional" },
      { key: "appinsights", label: "AppInsights", state: "ok", detail: "obs" },
      { key: "mcp", label: "MCP", state: "ok", detail: "policy-gated" },
    ],
    costGuardrail: { enabled: true, dailyUsdLimit: 25, warningOnly: true },
    ...overrides,
  };
}

describe("computePlatformReadiness", () => {
  it("is local-first when cloud is disabled; hybrid capabilities are local_only", () => {
    const r = computePlatformReadiness({ cloudEnabled: false, backendUrl: "", status: null, signals, now: NOW });
    expect(r.mode).toBe("local_first");
    expect(r.cloudEnabled).toBe(false);
    expect(r.categories.find((c) => c.id === "local_engineering_core")!.state).toBe("ready");
    expect(r.categories.find((c) => c.id === "test_intelligence")!.state).toBe("local_only");
    expect(r.categories.find((c) => c.id === "storage")!.state).toBe("not_configured");
    // 16 categories, 9 headline statuses.
    expect(r.categories).toHaveLength(16);
    expect(r.headline).toHaveLength(9);
  });

  it("is cloud-powered when the backend is reachable and healthy", () => {
    const r = computePlatformReadiness({ cloudEnabled: true, backendUrl: "https://api", status: fullStatus(), signals, now: NOW });
    expect(r.mode).toBe("cloud_powered");
    expect(r.categories.find((c) => c.id === "storage")!.state).toBe("ready");
    expect(r.categories.find((c) => c.id === "mcp_gateway")!.state).toBe("ready");
    expect(r.categories.find((c) => c.id === "cost_controls")!.state).toBe("ready");
    expect(r.score).toBeGreaterThan(80);
  });

  it("downgrades security when the backend allows anonymous access", () => {
    const r = computePlatformReadiness({
      cloudEnabled: true,
      backendUrl: "https://api",
      status: fullStatus({ authMode: "anonymous", signedInUser: null }),
      signals,
      now: NOW,
    });
    expect(r.categories.find((c) => c.id === "security")!.state).toBe("degraded");
  });

  it("flags a missing cost guardrail as not_configured", () => {
    const r = computePlatformReadiness({
      cloudEnabled: true,
      backendUrl: "https://api",
      status: fullStatus({ costGuardrail: { enabled: false, dailyUsdLimit: null, warningOnly: true } }),
      signals,
      now: NOW,
    });
    const cost = r.categories.find((c) => c.id === "cost_controls")!;
    expect(cost.state).toBe("not_configured");
    expect(cost.remediation).toBeTruthy();
  });

  it("is cloud_degraded when the backend reports degraded", () => {
    const r = computePlatformReadiness({
      cloudEnabled: true,
      backendUrl: "https://api",
      status: fullStatus({ backend: "degraded" }),
      signals,
      now: NOW,
    });
    expect(r.mode).toBe("cloud_degraded");
  });
});

describe("mapping helpers", () => {
  it("maps hybrid unconfigured to local_only but cloud unconfigured to not_configured", () => {
    expect(resourceStateToReadiness("unconfigured", "hybrid")).toBe("local_only");
    expect(resourceStateToReadiness("unconfigured", "cloud")).toBe("not_configured");
    expect(resourceStateToReadiness("ok", "cloud")).toBe("ready");
  });

  it("converts an MCP invocation into a unified job", () => {
    const inv: McpInvocation = {
      id: "inv1",
      projectId: "p1",
      serverId: "srv_azure",
      serverName: "Azure",
      toolName: "list_resource_groups",
      arguments: {},
      reason: "design review",
      requestedBy: "agent",
      approvalStatus: "pending",
      status: "queued",
      riskLevel: "medium",
      resultSummary: "",
      fullResultRef: "",
      policyReason: "requires approval",
      auditEventId: "a1",
      createdAt: NOW,
      updatedAt: NOW,
    };
    const job = mcpInvocationToJob(inv);
    expect(job.status).toBe("pending_approval");
    expect(job.canCancel).toBe(true);
    expect(job.source).toBe("mcp");
  });

  it("summarizes MCP audit events", () => {
    const events: McpAuditEvent[] = [
      { id: "1", timestamp: NOW, userId: "u", projectId: "p", serverId: "s", serverName: "S", toolName: "t", argumentsHash: "h", requestedBy: "agent", approvalStatus: "approved", status: "succeeded", resultSize: 10, riskLevel: "high", notes: "" },
      { id: "2", timestamp: NOW, userId: "u", projectId: "p", serverId: "s", serverName: "S", toolName: "t", argumentsHash: "h", requestedBy: "agent", approvalStatus: "not_required", status: "blocked_by_policy", resultSize: 0, riskLevel: "low", notes: "" },
    ];
    const s = summarizeMcpAudit(events);
    expect(s.total).toBe(2);
    expect(s.highRisk).toBe(1);
    expect(s.byStatus["succeeded"]).toBe(1);
  });
});

describe("buildFullCloudExecutionPack", () => {
  it("assembles a coherent document + manifest with disclaimers", () => {
    const readiness = computePlatformReadiness({ cloudEnabled: true, backendUrl: "https://api", status: fullStatus(), signals, now: NOW });
    const suggestions: AiSuggestion[] = [
      { id: "s1", source: "fmea_enricher", title: "Add brownout test", body: "Consider a test.", suggestedTarget: "test_case", confidence: 0.8, status: "new", originLabel: "agent", createdAt: NOW },
    ];
    const pack = buildFullCloudExecutionPack({
      projectName: "Bloomii",
      revision: "R1",
      generatedAt: NOW,
      localExecutionPack: "# Local pack\nSome content.",
      readiness,
      cloudStatus: fullStatus(),
      artifacts: [
        { id: "a1", kind: "datasheet", name: "ESP32 datasheet", status: "indexed", origin: "cloud", detail: "parsed+indexed", sizeBytes: 1000, updatedAt: NOW },
      ],
      jobs: [],
      invocations: [],
      auditEvents: [],
      aiSuggestions: suggestions,
    });
    expect(pack.document).toContain("Full Cloud Execution Pack");
    expect(pack.document).toContain("NOT a manufacturing-ready release");
    expect(pack.document).toContain("Add brownout test");
    expect(pack.manifest.kind).toBe("bloomii_full_cloud_execution_pack");
    expect(pack.manifest.sections.find((s) => s.id === "fmea_suggestions")!.available).toBe(true);
    expect(pack.manifest.readinessScore).toBe(readiness.score);
  });

  it("works offline with mostly empty sections", () => {
    const readiness = computePlatformReadiness({ cloudEnabled: false, backendUrl: "", status: null, signals, now: NOW });
    const pack = buildFullCloudExecutionPack({
      projectName: "Bloomii",
      revision: "R1",
      generatedAt: NOW,
      localExecutionPack: "local only",
      readiness,
      cloudStatus: null,
      artifacts: [],
      jobs: [],
      invocations: [],
      auditEvents: [],
      aiSuggestions: [],
    });
    expect(pack.document).toContain("Local-first");
    expect(pack.manifest.backendReachable).toBe(false);
    expect(pack.manifest.sections.find((s) => s.id === "knowledge_manifest")!.available).toBe(false);
  });
});
