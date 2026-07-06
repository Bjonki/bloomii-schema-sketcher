import { describe, it, expect } from "vitest";
import { McpClient, SERVER_TYPE_LABELS, PERMISSION_LABELS, RISK_LABELS } from "@/lib/mcp";
import { DEFAULT_CLOUD_CONFIG, type CloudConfig } from "@/lib/cloud";

function cfg(overrides: Partial<CloudConfig> = {}): CloudConfig {
  return { ...DEFAULT_CLOUD_CONFIG, ...overrides };
}
function fakeFetch(status: number, body: unknown): typeof fetch {
  return (async () => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } })) as unknown as typeof fetch;
}

describe("mcp constants", () => {
  it("labels server types, permissions, risk", () => {
    expect(SERVER_TYPE_LABELS.custom_bloomii).toBe("Custom Bloomii Hardware MCP Server");
    expect(PERMISSION_LABELS.requires_approval).toBe("Requires approval");
    expect(RISK_LABELS.critical).toBe("Critical");
  });
});

describe("McpClient", () => {
  it("guards when cloud disabled", async () => {
    const client = new McpClient({ config: cfg({ enabled: false }) });
    const res = await client.listServers();
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error.kind).toBe("disabled");
  });

  it("invokes through the gateway", async () => {
    let path = "";
    const fetchImpl = (async (url: string) => {
      path = url;
      return new Response(JSON.stringify({ id: "inv_1", serverId: "srv_bloomii", toolName: "get_current_revision", status: "succeeded", approvalStatus: "not_required", riskLevel: "low" }), { status: 200 });
    }) as unknown as typeof fetch;
    const client = new McpClient({ config: cfg({ enabled: true, backendUrl: "https://api.example.com" }), fetchImpl });
    const res = await client.invoke({ projectId: "p1", serverId: "srv_bloomii", toolName: "get_current_revision", arguments: {} });
    expect(path).toContain("/mcp/invoke");
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.value.status).toBe("succeeded");
  });

  it("parses a blocked invocation", async () => {
    const client = new McpClient({
      config: cfg({ enabled: true, backendUrl: "https://api.example.com" }),
      fetchImpl: fakeFetch(200, { id: "inv_2", serverId: "srv_azure", toolName: "delete_resource", status: "blocked_by_policy", approvalStatus: "not_required", riskLevel: "critical", policyReason: "block-listed" }),
    });
    const res = await client.invoke({ projectId: "p1", serverId: "srv_azure", toolName: "delete_resource", arguments: {} });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.value.status).toBe("blocked_by_policy");
      expect(res.value.riskLevel).toBe("critical");
    }
  });

  it("approves and patches policies via correct endpoints", async () => {
    const seen: string[] = [];
    const fetchImpl = (async (url: string, init?: RequestInit) => {
      seen.push(`${init?.method ?? "GET"} ${url}`);
      return new Response(JSON.stringify({ id: "x" }), { status: 200 });
    }) as unknown as typeof fetch;
    const client = new McpClient({ config: cfg({ enabled: true, backendUrl: "https://api.example.com" }), fetchImpl });
    await client.approve("inv_1");
    await client.patchPolicy("pol_1", { permission: "requires_approval" });
    await client.patchServer("srv_fetch", { enabled: true });
    expect(seen.some((s) => s.includes("POST") && s.includes("/mcp/invocations/inv_1/approve"))).toBe(true);
    expect(seen.some((s) => s.includes("PATCH") && s.includes("/mcp/policies/pol_1"))).toBe(true);
    expect(seen.some((s) => s.includes("PATCH") && s.includes("/mcp/servers/srv_fetch"))).toBe(true);
  });
});
