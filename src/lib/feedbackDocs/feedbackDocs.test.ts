import { describe, it, expect } from "vitest";
import { FeedbackDocClient, DOCUMENT_TYPE_OPTIONS, REVIEWER_ROLE_OPTIONS, SEVERITY_LABELS, ACTION_TYPE_LABELS } from "@/lib/feedbackDocs";
import { DEFAULT_CLOUD_CONFIG, type CloudConfig } from "@/lib/cloud";

function cfg(overrides: Partial<CloudConfig> = {}): CloudConfig {
  return { ...DEFAULT_CLOUD_CONFIG, ...overrides };
}
function fakeFetch(status: number, body: unknown): typeof fetch {
  return (async () => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } })) as unknown as typeof fetch;
}

describe("feedback doc constants", () => {
  it("has document types and reviewer roles", () => {
    expect(DOCUMENT_TYPE_OPTIONS.map((o) => o.value)).toContain("expert_review_pdf");
    expect(REVIEWER_ROLE_OPTIONS.map((o) => o.value)).toContain("pcb_designer");
  });
  it("labels severities and actions", () => {
    expect(SEVERITY_LABELS.critical).toBe("Critical");
    expect(ACTION_TYPE_LABELS.create_change_request).toBe("Create change request");
  });
});

describe("FeedbackDocClient", () => {
  it("guards when cloud disabled", async () => {
    const client = new FeedbackDocClient({ config: cfg({ enabled: false }) });
    const res = await client.list("p1");
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error.kind).toBe("disabled");
  });

  it("pastes feedback", async () => {
    let path = "";
    const fetchImpl = (async (url: string) => {
      path = url;
      return new Response(JSON.stringify({ id: "fbdoc_1", filename: "pasted.txt", projectId: "p1", segmentCount: 3 }), { status: 200 });
    }) as unknown as typeof fetch;
    const client = new FeedbackDocClient({ config: cfg({ enabled: true, backendUrl: "https://api.example.com" }), fetchImpl });
    const res = await client.paste({ projectId: "p1", text: "some feedback" });
    expect(path).toContain("/feedback-docs/paste");
    expect(res.ok).toBe(true);
  });

  it("parses a classification output", async () => {
    const client = new FeedbackDocClient({
      config: cfg({ enabled: true, backendUrl: "https://api.example.com" }),
      fetchImpl: fakeFetch(200, {
        documentId: "fbdoc_1",
        feedbackItems: [{ id: "seg_1", documentId: "fbdoc_1", projectId: "p1", text: "antenna keepout missing", pageNumber: 1, sourceLocation: "page 1, item 1", detectedCategory: "rf_antenna", detectedSeverity: "critical", confidence: "high", suggestedLinks: [], proposedFeedbackItem: { title: "antenna keepout missing", summary: "antenna keepout missing", category: "rf_antenna", severity: "critical", feedbackType: "required_change", dueStage: "before_pcb_layout", affectedArtifacts: [] }, approved: false }],
        summary: "1 segment",
        criticalIssues: ["antenna keepout missing"],
        majorIssues: [],
        suggestions: [],
        openQuestions: [],
        proposedActions: [{ id: "fbact_1", actionType: "create_pcb_constraint", title: "antenna keepout", description: "", targetModule: "pcb", segmentIds: ["seg_1"], payload: {}, sourceCitations: [], confidence: "high", requiresUserApproval: true }],
        sourceCitations: [],
        usedLiveModel: false,
      }),
    });
    const res = await client.classify("fbdoc_1", { projectContext: {} });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.value.criticalIssues).toHaveLength(1);
      expect(res.value.proposedActions[0].actionType).toBe("create_pcb_constraint");
    }
  });

  it("applies approved segments", async () => {
    let path = "";
    const fetchImpl = (async (url: string) => {
      path = url;
      return new Response(JSON.stringify({ proposals: [], combinedFeedbackText: "- item", approvedSegmentCount: 1 }), { status: 200 });
    }) as unknown as typeof fetch;
    const client = new FeedbackDocClient({ config: cfg({ enabled: true, backendUrl: "https://api.example.com" }), fetchImpl });
    const res = await client.apply("fbdoc_1", { segmentIds: ["seg_1"], actionIds: [] });
    expect(path).toContain("/feedback-docs/fbdoc_1/apply");
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.value.approvedSegmentCount).toBe(1);
  });
});
