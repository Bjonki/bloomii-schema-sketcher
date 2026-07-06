import { describe, it, expect } from "vitest";
import { DatasheetClient, ROLE_OPTIONS, APPLY_TARGETS, isVerified, TARGET_MODULE_LABELS } from "@/lib/datasheets";
import { DEFAULT_CLOUD_CONFIG, type CloudConfig } from "@/lib/cloud";

function cfg(overrides: Partial<CloudConfig> = {}): CloudConfig {
  return { ...DEFAULT_CLOUD_CONFIG, ...overrides };
}
function fakeFetch(status: number, body: unknown): typeof fetch {
  return (async () => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } })) as unknown as typeof fetch;
}

describe("datasheet constants", () => {
  it("exposes component roles + apply targets", () => {
    expect(ROLE_OPTIONS.map((r) => r.value)).toContain("esp32_module");
    expect(APPLY_TARGETS).toContain("pcb_constraints");
    expect(TARGET_MODULE_LABELS.electrical_budget).toBe("Electrical Budget");
  });
  it("isVerified only true for verified states", () => {
    expect(isVerified("user_verified")).toBe(true);
    expect(isVerified("expert_verified")).toBe(true);
    expect(isVerified("extracted_unverified")).toBe(false);
    expect(isVerified("rejected")).toBe(false);
  });
});

describe("DatasheetClient", () => {
  it("guards when cloud disabled", async () => {
    const client = new DatasheetClient({ config: cfg({ enabled: false }) });
    const res = await client.list("p1");
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error.kind).toBe("disabled");
  });

  it("parses an extraction response with unverified fields", async () => {
    const client = new DatasheetClient({
      config: cfg({ enabled: true, backendUrl: "https://api.example.com" }),
      fetchImpl: fakeFetch(200, {
        id: "spec_1",
        datasheetId: "ds_1",
        projectId: "p1",
        componentRole: "esp32_module",
        partNumber: "ESP32-WROOM-32",
        manufacturer: "Espressif",
        extractedFields: [{ id: "fld_1", name: "Supply voltage", value: "3.0 V to 3.6 V", unit: "V", category: "electrical", sourcePage: 1, sourceText: "supply voltage", confidence: "medium", verificationStatus: "extracted_unverified", notes: "" }],
        sourceCitations: [],
        confidence: "medium",
        verificationStatus: "extracted_unverified",
        warnings: [],
        usedLiveModel: false,
        createdAt: "2026-07-05T00:00:00Z",
      }),
    });
    const res = await client.extract("ds_1");
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.value.extractedFields[0].verificationStatus).toBe("extracted_unverified");
      expect(res.value.usedLiveModel).toBe(false);
    }
  });

  it("posts multipart on upload", async () => {
    let sawForm = false;
    const fetchImpl = (async (_url: string, init?: RequestInit) => {
      sawForm = init?.body instanceof FormData;
      return new Response(JSON.stringify({ id: "ds_1", filename: "x.pdf", projectId: "p1" }), { status: 200 });
    }) as unknown as typeof fetch;
    const client = new DatasheetClient({ config: cfg({ enabled: true, backendUrl: "https://api.example.com" }), fetchImpl });
    const res = await client.uploadDatasheet(new Blob(["x"]), { projectId: "p1", filename: "x.pdf", componentRole: "regulator" });
    expect(res.ok).toBe(true);
    expect(sawForm).toBe(true);
  });

  it("applies to a target module", async () => {
    let path = "";
    const fetchImpl = (async (url: string) => {
      path = url;
      return new Response(JSON.stringify({ proposals: [], skippedUnverified: ["fld_1"] }), { status: 200 });
    }) as unknown as typeof fetch;
    const client = new DatasheetClient({ config: cfg({ enabled: true, backendUrl: "https://api.example.com" }), fetchImpl });
    const res = await client.apply("ds_1", { specId: "spec_1", targetModule: "electrical_budget", fieldIds: [], candidateComponentId: "esp32" });
    expect(path).toContain("/datasheets/ds_1/apply");
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.value.skippedUnverified).toContain("fld_1");
  });
});
