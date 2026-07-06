import { describe, it, expect } from "vitest";
import { TestIntelClient, DATASET_TYPE_OPTIONS, ANOMALY_TYPE_LABELS } from "@/lib/testIntelligence";
import { DEFAULT_CLOUD_CONFIG, type CloudConfig } from "@/lib/cloud";

function cfg(overrides: Partial<CloudConfig> = {}): CloudConfig {
  return { ...DEFAULT_CLOUD_CONFIG, ...overrides };
}
function fakeFetch(status: number, body: unknown): typeof fetch {
  return (async () => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } })) as unknown as typeof fetch;
}

describe("test intelligence constants", () => {
  it("has dataset types and anomaly labels", () => {
    expect(DATASET_TYPE_OPTIONS.map((o) => o.value)).toContain("telemetry_csv");
    expect(ANOMALY_TYPE_LABELS.weak_rssi).toBe("Weak RSSI");
  });
});

describe("TestIntelClient", () => {
  it("guards when cloud disabled", async () => {
    const client = new TestIntelClient({ config: cfg({ enabled: false }) });
    const res = await client.list("p1");
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error.kind).toBe("disabled");
  });

  it("uploads via multipart", async () => {
    let form = false;
    const fetchImpl = (async (_u: string, init?: RequestInit) => {
      form = init?.body instanceof FormData;
      return new Response(JSON.stringify({ id: "ds_1", filename: "s.log", projectId: "p1" }), { status: 200 });
    }) as unknown as typeof fetch;
    const client = new TestIntelClient({ config: cfg({ enabled: true, backendUrl: "https://api.example.com" }), fetchImpl });
    const res = await client.uploadDataset(new Blob(["x"]), { projectId: "p1", filename: "s.log", datasetType: "serial_log" });
    expect(res.ok).toBe(true);
    expect(form).toBe(true);
  });

  it("parses an analysis result with signals + anomalies", async () => {
    const client = new TestIntelClient({
      config: cfg({ enabled: true, backendUrl: "https://api.example.com" }),
      fetchImpl: fakeFetch(200, {
        datasetId: "ds_1",
        datasetType: "telemetry_csv",
        rowCount: 5,
        signals: [{ datasetId: "ds_1", signalName: "temperature", sampleCount: 5, min: 20, max: 40, mean: 26, median: 22, missingCount: 1, anomalyCount: 1, trendSummary: "rising", qualityFlags: [], notes: "" }],
        anomalies: [{ id: "anom_1", datasetId: "ds_1", signalName: "humidity", anomalyType: "humidity_out_of_bounds", index: 2, timestamp: null, value: 120, severity: "error", message: "Humidity 120 outside 0-100" }],
        charts: [{ signalName: "temperature", unit: "°C", points: [{ index: 0, t: null, value: 20 }], markers: [] }],
        logSummary: null,
        wifiQuality: null,
        powerStability: null,
        soilCalibration: null,
        detectedIssues: ["Humidity values outside 0-100 %RH detected."],
        warnings: [],
      }),
    });
    const res = await client.analyze("ds_1");
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.value.signals[0].signalName).toBe("temperature");
      expect(res.value.anomalies[0].anomalyType).toBe("humidity_out_of_bounds");
      expect(res.value.charts).toHaveLength(1);
    }
  });

  it("posts report with project context", async () => {
    let path = "";
    const fetchImpl = (async (url: string) => {
      path = url;
      return new Response(JSON.stringify({ id: "tir_1", datasetId: "ds_1", summary: "ok", detectedIssues: [], linkedFmeaItems: [], linkedTestCases: [], linkedRequirements: [], recommendations: [], chartSignals: [], usedLiveModel: false, disclaimer: "limited data", createdAt: "" }), { status: 200 });
    }) as unknown as typeof fetch;
    const client = new TestIntelClient({ config: cfg({ enabled: true, backendUrl: "https://api.example.com" }), fetchImpl });
    const res = await client.makeReport("ds_1", { fmea: [] });
    expect(path).toContain("/test-intel/datasets/ds_1/report");
    expect(res.ok).toBe(true);
  });
});
