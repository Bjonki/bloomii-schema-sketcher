import { describe, it, expect } from "vitest";
import { AgentClient, AGENT_OPTIONS, QUICK_RUNS, ACTION_TYPE_LABELS } from "@/lib/agents";
import { DEFAULT_CLOUD_CONFIG, type CloudConfig } from "@/lib/cloud";

function cfg(overrides: Partial<CloudConfig> = {}): CloudConfig {
  return { ...DEFAULT_CLOUD_CONFIG, ...overrides };
}

function fakeFetch(status: number, body: unknown): typeof fetch {
  return (async () => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } })) as unknown as typeof fetch;
}

describe("agent constants", () => {
  it("exposes all 10 agent types", () => {
    expect(AGENT_OPTIONS).toHaveLength(10);
    expect(AGENT_OPTIONS.map((a) => a.value)).toContain("hardware_design_reviewer");
  });

  it("has hardware quick runs", () => {
    expect(QUICK_RUNS.length).toBeGreaterThanOrEqual(7);
    expect(QUICK_RUNS.some((q) => q.label.toLowerCase().includes("pcb"))).toBe(true);
  });

  it("labels every action type", () => {
    expect(ACTION_TYPE_LABELS.create_fmea_item).toBe("Create FMEA item");
    expect(ACTION_TYPE_LABELS.no_action).toBe("No action");
  });
});

describe("AgentClient", () => {
  it("guards when cloud disabled", async () => {
    const client = new AgentClient({ config: cfg({ enabled: false }) });
    const res = await client.listRuns("p1");
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error.kind).toBe("disabled");
  });

  it("parses an agent run response", async () => {
    const client = new AgentClient({
      config: cfg({ enabled: true, backendUrl: "https://api.example.com" }),
      fetchImpl: fakeFetch(200, {
        id: "run_1",
        projectId: "p1",
        revisionId: "0.1",
        agentType: "hardware_design_reviewer",
        input: "review",
        groundingScope: "current_revision",
        retrievedSources: [],
        toolCalls: [],
        output: { summary: "ok", blockers: [], warnings: [], suggestedChanges: [], assumptions: [] },
        proposedActions: [{ id: "act_1", actionType: "create_test_case", title: "t", description: "", targetModule: "test_plan", targetIds: [], confidence: "medium", requiresUserApproval: true, rationale: "r", sourceCitations: [], status: "proposed", payload: {} }],
        status: "needs_review",
        costEstimate: { model: "fallback", deployment: null, promptTokensEstimate: 10, completionTokensEstimate: 5, retrievedChunks: 0, usedLiveModel: false, note: "offline" },
        provider: "azure_openai",
        createdAt: "2026-07-05T00:00:00Z",
        completedAt: "2026-07-05T00:00:01Z",
      }),
    });
    const res = await client.run({
      projectId: "p1",
      revisionId: "0.1",
      agentType: "hardware_design_reviewer",
      input: "review",
      groundingScope: "current_revision",
      projectContext: {},
      options: {},
    });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.value.proposedActions).toHaveLength(1);
      expect(res.value.status).toBe("needs_review");
      expect(res.value.costEstimate.usedLiveModel).toBe(false);
    }
  });

  it("approves an action via POST", async () => {
    let path = "";
    const fetchImpl = (async (url: string) => {
      path = url;
      return new Response(JSON.stringify({ id: "run_1", proposedActions: [] }), { status: 200 });
    }) as unknown as typeof fetch;
    const client = new AgentClient({ config: cfg({ enabled: true, backendUrl: "https://api.example.com" }), fetchImpl });
    await client.approveAction("run_1", "act_1");
    expect(path).toContain("/agents/runs/run_1/actions/act_1/approve");
  });
});

describe("AgentClient.ask (primary assistant)", () => {
  it("posts to /agents/ask and parses a routed hardware answer", async () => {
    let path = "";
    const fetchImpl = (async (url: string) => {
      path = url;
      return new Response(
        JSON.stringify({
          answer: "Direct answer first. Then why it matters.",
          intent: {
            intent: "hardware_readiness",
            confidence: 0.8,
            reason: "readiness",
            recommendedAgent: "hardware_design_reviewer",
            requiresRetrieval: true,
            requiresLiveAi: true,
            allowProjectActions: true,
            responseMode: "specialist_review",
          },
          aiProvenance: { provider: "azure_openai", liveModelCall: true, fallbackUsed: false, promptTokens: 1, completionTokens: 1, totalTokens: 2, latencyMs: 5, ragUsed: true, searchUsed: true, groundedSourcesCount: 0 },
          retrievalProvenance: { searchUsed: true, groundedSourcesCount: 0, sources: [] },
          findings: ["4 critical PCB constraint(s) open before PCB prep."],
          proposedActions: [{ id: "act_1", actionType: "create_test_case", title: "Add test", description: "", targetModule: "test_plan", targetIds: [], confidence: "medium", requiresUserApproval: true, rationale: "", sourceCitations: [], status: "proposed", payload: {} }],
          suggestedNextPrompts: ["What should I do next?"],
          scopeGuarded: false,
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }) as unknown as typeof fetch;
    const client = new AgentClient({ config: cfg({ enabled: true, backendUrl: "https://api.example.com" }), fetchImpl });
    const res = await client.ask({ projectId: "cp_1", revisionId: "0.1", message: "Are we ready for PCB prep?" });
    expect(path).toContain("/agents/ask");
    expect(res.ok).toBe(true);
    if (res.ok) {
      // answerSummary present (rendered above findings by the component) + provenance present for the AiSourceBadge.
      expect(res.value.answer.length).toBeGreaterThan(0);
      expect(res.value.aiProvenance?.liveModelCall).toBe(true);
      expect(res.value.findings.some((f) => f.includes("PCB constraint"))).toBe(true);
      expect(res.value.intent.recommendedAgent).toBe("hardware_design_reviewer");
      expect(res.value.scopeGuarded).toBe(false);
    }
  });

  it("parses an out-of-scope scope-guard answer with no findings or actions", async () => {
    const client = new AgentClient({
      config: cfg({ enabled: true, backendUrl: "https://api.example.com" }),
      fetchImpl: fakeFetch(200, {
        answer: "I'm focused on Bloomii hardware and greenhouse product work…",
        intent: { intent: "out_of_scope", confidence: 0.85, reason: "oos", recommendedAgent: null, requiresRetrieval: false, requiresLiveAi: false, allowProjectActions: false, responseMode: "scope_guard" },
        aiProvenance: { provider: "unknown", liveModelCall: false, fallbackUsed: false, promptTokens: 0, completionTokens: 0, totalTokens: 0, latencyMs: 0, ragUsed: false, searchUsed: false, groundedSourcesCount: 0 },
        retrievalProvenance: null,
        findings: [],
        proposedActions: [],
        suggestedNextPrompts: ["What should I do next?"],
        scopeGuarded: true,
      }),
    });
    const res = await client.ask({ projectId: "cp_1", revisionId: "0.1", message: "Give me a pancake recipe?" });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.value.scopeGuarded).toBe(true);
      expect(res.value.findings).toHaveLength(0);
      expect(res.value.proposedActions).toHaveLength(0);
      expect(res.value.intent.recommendedAgent).toBeNull();
      expect(res.value.aiProvenance?.liveModelCall).toBe(false);
    }
  });
});
