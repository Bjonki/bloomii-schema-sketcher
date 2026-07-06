import { describe, it, expect } from "vitest";
import { KnowledgeClient, RAG_PRESET_QUESTIONS, ARTIFACT_TYPE_OPTIONS, DEFAULT_SEARCH_FILTERS } from "@/lib/knowledge";
import { DEFAULT_CLOUD_CONFIG, type CloudConfig } from "@/lib/cloud";

function cfg(overrides: Partial<CloudConfig> = {}): CloudConfig {
  return { ...DEFAULT_CLOUD_CONFIG, ...overrides };
}

function fakeFetch(status: number, body: unknown): typeof fetch {
  return (async () =>
    new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } })) as unknown as typeof fetch;
}

describe("knowledge constants", () => {
  it("exposes the hardware preset questions", () => {
    expect(RAG_PRESET_QUESTIONS.length).toBeGreaterThanOrEqual(7);
    expect(RAG_PRESET_QUESTIONS.some((q) => q.toLowerCase().includes("fmea"))).toBe(true);
  });

  it("lists artifact type options including datasheet + internal types", () => {
    const values = ARTIFACT_TYPE_OPTIONS.map((o) => o.value);
    expect(values).toContain("datasheet");
    expect(values).toContain("fmea");
    expect(values).toContain("hardware_brief");
  });
});

describe("KnowledgeClient local-first guards", () => {
  it("returns disabled when cloud off", async () => {
    const client = new KnowledgeClient({ config: cfg({ enabled: false }) });
    const res = await client.listArtifacts("p1");
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error.kind).toBe("disabled");
  });

  it("returns not_configured when no backend url", async () => {
    const client = new KnowledgeClient({ config: cfg({ enabled: true, backendUrl: "" }) });
    const res = await client.indexStatus("p1");
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error.kind).toBe("not_configured");
  });

  it("parses a RAG answer response", async () => {
    const client = new KnowledgeClient({
      config: cfg({ enabled: true, backendUrl: "https://api.example.com" }),
      fetchImpl: fakeFetch(200, {
        answer: "Antenna keepout is 15mm [1].",
        citations: [{ artifactId: "a1", filename: "brief.md", artifactType: "pcb_constraints", sectionTitle: null, pageNumber: null, revisionId: "0.1" }],
        retrievedChunks: [],
        confidence: "medium",
        limitations: ["single source"],
        suggestedNextActions: ["Add a PCB constraint."],
        usedFallback: true,
        scope: "all_revisions",
      }),
    });
    const res = await client.ragQuery({
      projectId: "p1",
      query: "antenna keepout?",
      scope: "all_revisions",
      topK: 8,
      filters: { ...DEFAULT_SEARCH_FILTERS },
      requireCitations: true,
      answerStyle: "engineering_review",
      revisionId: "0.1",
    });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.value.citations).toHaveLength(1);
      expect(res.value.confidence).toBe("medium");
    }
  });

  it("sends multipart upload without throwing", async () => {
    let sawForm = false;
    const fetchImpl = (async (_url: string, init?: RequestInit) => {
      sawForm = init?.body instanceof FormData;
      return new Response(JSON.stringify({ id: "kart_1", projectId: "p1", filename: "d.pdf" }), { status: 200 });
    }) as unknown as typeof fetch;
    const client = new KnowledgeClient({ config: cfg({ enabled: true, backendUrl: "https://api.example.com" }), fetchImpl });
    const res = await client.uploadArtifact(new Blob(["x"]), { projectId: "p1", filename: "d.pdf", artifactType: "datasheet" });
    expect(res.ok).toBe(true);
    expect(sawForm).toBe(true);
  });
});
