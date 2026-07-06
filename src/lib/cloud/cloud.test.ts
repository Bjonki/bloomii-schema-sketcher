import { describe, it, expect } from "vitest";
import {
  CloudClient,
  DEFAULT_CLOUD_CONFIG,
  buildCloudManifest,
  canPull,
  canPush,
  contentHash,
  decideSync,
  manifestToJson,
} from "@/lib/cloud";
import type { CloudConfig, CloudProject } from "@/lib/cloud";
import { createDefaultBloomiiProject } from "@/data/defaultProject";

const NOW = "2026-07-05T12:00:00.000Z";

function cfg(overrides: Partial<CloudConfig> = {}): CloudConfig {
  return { ...DEFAULT_CLOUD_CONFIG, ...overrides };
}

function fakeFetch(status: number, body: unknown): typeof fetch {
  return (async () =>
    new Response(JSON.stringify(body), {
      status,
      headers: { "Content-Type": "application/json" },
    })) as unknown as typeof fetch;
}

describe("contentHash", () => {
  it("is deterministic and changes with content", () => {
    expect(contentHash("hello")).toBe(contentHash("hello"));
    expect(contentHash("hello")).not.toBe(contentHash("hello!"));
    expect(contentHash("")).toMatch(/^[0-9a-f]{8}$/);
  });
});

describe("buildCloudManifest", () => {
  it("summarizes artifacts with hashes and sizes", () => {
    const project = createDefaultBloomiiProject();
    const manifest = buildCloudManifest(
      project,
      "owner-1",
      [
        { filename: "brief.md", artifactType: "hardware_brief", content: "# Brief", contentType: "text/markdown" },
        { filename: "bom.csv", artifactType: "bom", content: "ref,qty\nU1,1", contentType: "text/csv" },
      ],
      NOW,
    );
    expect(manifest.totalArtifacts).toBe(2);
    expect(manifest.totalSizeBytes).toBeGreaterThan(0);
    expect(manifest.artifacts[0].hash).toMatch(/^[0-9a-f]{8}$/);
    expect(manifest.ownerId).toBe("owner-1");
    expect(manifest.disclaimer).toContain("never manufacturing-ready");
    expect(JSON.parse(manifestToJson(manifest)).name).toBe(project.projectName);
  });
});

describe("decideSync", () => {
  const base: CloudProject = {
    id: "cp1",
    localProjectId: "lp1",
    name: "Bloomii",
    revision: "0.1",
    ownerId: "owner-1",
    createdAt: NOW,
    updatedAt: NOW,
    syncStatus: "synced",
    lastSyncedAt: NOW,
    storageContainer: "proj-cp1",
    searchIndexName: "bloomii-cp1",
    metadata: {},
  };

  it("returns local_only when no cloud project", () => {
    const d = decideSync(NOW, null);
    expect(d.status).toBe("local_only");
    expect(canPush(d)).toBe(true);
  });

  it("detects local_newer", () => {
    const d = decideSync("2026-07-05T13:00:00.000Z", base);
    expect(d.status).toBe("local_newer");
    expect(canPush(d)).toBe(true);
    expect(canPull(d)).toBe(false);
  });

  it("detects cloud_newer", () => {
    const d = decideSync(NOW, { ...base, updatedAt: "2026-07-05T13:00:00.000Z" });
    expect(d.status).toBe("cloud_newer");
    expect(canPull(d)).toBe(true);
    expect(canPush(d)).toBe(false);
  });

  it("detects conflict requiring manual merge", () => {
    const d = decideSync("2026-07-05T13:00:00.000Z", {
      ...base,
      updatedAt: "2026-07-05T14:00:00.000Z",
    });
    expect(d.status).toBe("conflict");
    expect(d.requiresManualMerge).toBe(true);
    expect(canPush(d)).toBe(false);
    expect(canPull(d)).toBe(false);
  });

  it("returns synced when nothing changed", () => {
    const d = decideSync(NOW, base);
    expect(d.status).toBe("synced");
  });
});

describe("CloudClient local-first guards", () => {
  it("returns disabled error when cloud off", async () => {
    const client = new CloudClient({ config: cfg({ enabled: false }) });
    const res = await client.health();
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error.kind).toBe("disabled");
  });

  it("returns not_configured when no backend url", async () => {
    const client = new CloudClient({ config: cfg({ enabled: true, backendUrl: "" }) });
    const res = await client.status();
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error.kind).toBe("not_configured");
  });

  it("parses a successful health response", async () => {
    const client = new CloudClient({
      config: cfg({ enabled: true, backendUrl: "https://api.example.com" }),
      fetchImpl: fakeFetch(200, { status: "ok", version: "1.0.0", time: NOW }),
    });
    const res = await client.health();
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.value.status).toBe("ok");
  });

  it("does not retry a non-retryable 400 and surfaces http error", async () => {
    let calls = 0;
    const fetchImpl = (async () => {
      calls++;
      return new Response("bad", { status: 400, statusText: "Bad Request" });
    }) as unknown as typeof fetch;
    const client = new CloudClient({
      config: cfg({ enabled: true, backendUrl: "https://api.example.com" }),
      fetchImpl,
      maxRetries: 3,
    });
    const res = await client.getJob("job-1");
    expect(calls).toBe(1);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error.kind).toBe("http");
  });

  it("sends bearer token from the token provider", async () => {
    let seenAuth = "";
    const fetchImpl = (async (_url: string, init?: RequestInit) => {
      seenAuth = (init?.headers as Record<string, string>)?.Authorization ?? "";
      return new Response(JSON.stringify({ status: "ok", version: "1", time: NOW }), { status: 200 });
    }) as unknown as typeof fetch;
    const client = new CloudClient({
      config: cfg({ enabled: true, backendUrl: "https://api.example.com" }),
      fetchImpl,
      tokenProvider: () => "user-token-123",
    });
    await client.health();
    expect(seenAuth).toBe("Bearer user-token-123");
  });
});
