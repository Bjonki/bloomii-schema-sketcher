import { describe, it, expect } from "vitest";
import { AiReasoningClient, KIND_LABELS, PROPOSAL_TYPE_LABELS } from "@/lib/aiReasoning";
import { DEFAULT_CLOUD_CONFIG, type CloudConfig } from "@/lib/cloud";

function cfg(overrides: Partial<CloudConfig> = {}): CloudConfig {
  return { ...DEFAULT_CLOUD_CONFIG, ...overrides };
}
function fakeFetch(status: number, body: unknown): typeof fetch {
  return (async () => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } })) as unknown as typeof fetch;
}

describe("ai reasoning constants", () => {
  it("labels kinds and proposals", () => {
    expect(KIND_LABELS.pcb_blockers).toBe("PCB blockers");
    expect(PROPOSAL_TYPE_LABELS.change_request).toBe("Change request");
  });
});

describe("AiReasoningClient", () => {
  it("guards when cloud disabled", async () => {
    const client = new AiReasoningClient({ config: cfg({ enabled: false }) });
    const res = await client.enrichFmea({ projectId: "p1", projectContext: {} });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error.kind).toBe("disabled");
  });

  it("parses a reasoning result with proposals + suppressionReasonable", async () => {
    const client = new AiReasoningClient({
      config: cfg({ enabled: true, backendUrl: "https://api.example.com" }),
      fetchImpl: fakeFetch(200, {
        kind: "rule_explanation",
        summary: "No 3V3 rail",
        sections: [{ title: "Suggested fixes", body: "", items: ["Confirm the regulator"] }],
        proposals: [{ id: "prop_1", proposalType: "change_request", title: "Resolve no_3v3", description: "", rationale: "", severity: "critical", dueStage: "before_pcb_layout", targetModule: "revisions", payload: {}, sourceCitations: [], confidence: "high", requiresUserApproval: true }],
        sourceCitations: [],
        assumptions: ["No live model configured."],
        suppressionReasonable: false,
        confidence: "high",
        usedLiveModel: false,
        disclaimer: "AI reasoning augments deterministic systems...",
        createdAt: "2026-07-05T00:00:00Z",
      }),
    });
    const res = await client.explainRule({ projectId: "p1", projectContext: {}, input: { ruleResult: { ruleId: "no_3v3", severity: "critical", message: "No 3V3" } } });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.value.suppressionReasonable).toBe(false);
      expect(res.value.proposals[0].proposalType).toBe("change_request");
    }
  });

  it("routes each capability to its endpoint", async () => {
    const seen: string[] = [];
    const fetchImpl = (async (url: string) => {
      seen.push(url);
      return new Response(JSON.stringify({ kind: "test_gaps", summary: "", sections: [], proposals: [], sourceCitations: [], assumptions: [], suppressionReasonable: null, confidence: "medium", usedLiveModel: false, disclaimer: "", createdAt: "" }), { status: 200 });
    }) as unknown as typeof fetch;
    const client = new AiReasoningClient({ config: cfg({ enabled: true, backendUrl: "https://api.example.com" }), fetchImpl });
    await client.testGaps({ projectId: "p1", projectContext: {} });
    await client.pcbBlockers({ projectId: "p1", projectContext: {} });
    await client.summarizeImpact({ projectId: "p1", projectContext: {} });
    expect(seen.some((u) => u.includes("/ai-reasoning/tests/gaps"))).toBe(true);
    expect(seen.some((u) => u.includes("/ai-reasoning/pcb/blockers"))).toBe(true);
    expect(seen.some((u) => u.includes("/ai-reasoning/impact/summarize"))).toBe(true);
  });
});
