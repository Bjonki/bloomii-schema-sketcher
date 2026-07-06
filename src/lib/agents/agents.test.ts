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
