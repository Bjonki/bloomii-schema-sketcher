import { useCallback, useEffect, useMemo, useState } from "react";
import { Network, RefreshCw, Loader2, CircleCheck, Play, ShieldCheck } from "lucide-react";
import { PanelHeader, Card, SectionCard, Field, Select, TextArea, Badge, Button } from "@/components/ui";
import { useProjectStore } from "@/store/useProjectStore";
import { downloadTextFile } from "@/lib/export/exportTypes";
import {
  McpClient,
  type McpAuditEvent,
  type McpInvocation,
  type McpServerConfig,
  type McpToolDescriptor,
  type McpToolPolicy,
} from "@/lib/mcp";
import { McpServerRegistry } from "./McpServerRegistry";
import { McpToolPolicyEditor } from "./McpToolPolicyEditor";
import { McpInvocationReview } from "./McpInvocationReview";
import { McpAuditLog } from "./McpAuditLog";

type Tab = "servers" | "policies" | "queue" | "audit";

/**
 * Secure MCP Gateway settings. Controlled access from Bloomii agents to external
 * MCP servers: allow-lists, per-tool policies, approval queue, and audit.
 * DEFAULT DENY; community/public servers are flagged for review. Local-first.
 */
export function McpSettingsPage() {
  const cloudConfig = useProjectStore((s) => s.cloudConfig);
  const project = useProjectStore((s) => s.project);
  const fmeaItems = useProjectStore((s) => s.fmeaItems);
  const revisions = useProjectStore((s) => s.revisions);
  const currentRevisionId = useProjectStore((s) => s.currentRevisionId);

  const client = useMemo(() => new McpClient({ config: cloudConfig }), [cloudConfig]);
  const enabled = cloudConfig.enabled && cloudConfig.backendUrl.trim().length > 0;

  const [tab, setTab] = useState<Tab>("servers");
  const [servers, setServers] = useState<McpServerConfig[]>([]);
  const [toolsByServer, setToolsByServer] = useState<Record<string, McpToolDescriptor[]>>({});
  const [loadingTools, setLoadingTools] = useState<string | null>(null);
  const [selectedServer, setSelectedServer] = useState<McpServerConfig | null>(null);
  const [policies, setPolicies] = useState<McpToolPolicy[]>([]);
  const [invocations, setInvocations] = useState<McpInvocation[]>([]);
  const [audit, setAudit] = useState<McpAuditEvent[]>([]);
  const [statusFilter, setStatusFilter] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Test-invoke form.
  const [invServer, setInvServer] = useState("srv_bloomii");
  const [invTool, setInvTool] = useState("get_current_revision");
  const [invArgs, setInvArgs] = useState("{}");

  const flash = (m: string) => {
    setToast(m);
    setTimeout(() => setToast(null), 3500);
  };

  const projectContext = useMemo(() => {
    const rev = revisions.find((r) => r.id === currentRevisionId);
    return {
      currentRevision: rev ? { code: rev.revisionCode, status: rev.status } : null,
      fmeaTopRisks: [...fmeaItems].sort((a, b) => b.rpn - a.rpn).slice(0, 6).map((f) => ({ code: f.fmeaCode, failureMode: f.failureMode })),
    };
  }, [revisions, currentRevisionId, fmeaItems]);

  const refreshServers = useCallback(async () => {
    if (!enabled) return;
    const res = await client.listServers();
    if (res.ok) setServers(res.value);
  }, [client, enabled]);

  const refreshInvocations = useCallback(async () => {
    if (!enabled) return;
    const res = await client.listInvocations(project.id);
    if (res.ok) setInvocations(res.value);
  }, [client, enabled, project.id]);

  const refreshAudit = useCallback(async () => {
    if (!enabled) return;
    const res = await client.audit({ projectId: project.id, status: statusFilter || undefined });
    if (res.ok) setAudit(res.value);
  }, [client, enabled, project.id, statusFilter]);

  useEffect(() => {
    if (enabled) {
      void refreshServers();
      void refreshInvocations();
    }
  }, [enabled, refreshServers, refreshInvocations]);

  useEffect(() => {
    if (enabled && tab === "audit") void refreshAudit();
  }, [enabled, tab, refreshAudit]);

  const loadTools = useCallback(
    async (server: McpServerConfig) => {
      setLoadingTools(server.id);
      const res = await client.getServerTools(server.id);
      if (res.ok) setToolsByServer((prev) => ({ ...prev, [server.id]: res.value }));
      setLoadingTools(null);
    },
    [client],
  );

  const toggleServer = useCallback(
    async (server: McpServerConfig, next: boolean) => {
      if (next && server.community) {
        const ok = window.confirm(`"${server.name}" is a community/public MCP server. Review its source and permissions before enabling. Continue?`);
        if (!ok) return;
      }
      const res = await client.patchServer(server.id, { enabled: next });
      if (res.ok) {
        flash(`${server.name} ${next ? "enabled" : "disabled"}.`);
        void refreshServers();
      }
    },
    [client, refreshServers],
  );

  const openPolicies = useCallback(
    async (server: McpServerConfig) => {
      setSelectedServer(server);
      setTab("policies");
      const res = await client.listPolicies(server.id);
      if (res.ok) setPolicies(res.value);
    },
    [client],
  );

  const patchPolicy = useCallback(
    async (policyId: string, patch: Partial<McpToolPolicy>) => {
      const res = await client.patchPolicy(policyId, patch);
      if (res.ok) setPolicies((prev) => prev.map((p) => (p.id === policyId ? res.value : p)));
    },
    [client],
  );

  const testInvoke = useCallback(async () => {
    let args: Record<string, unknown> = {};
    try {
      args = JSON.parse(invArgs || "{}");
    } catch {
      flash("Arguments must be valid JSON.");
      return;
    }
    const res = await client.invoke({ projectId: project.id, serverId: invServer, toolName: invTool, arguments: args, reason: "Manual test from MCP settings", requestedBy: "user", projectContext });
    if (res.ok) {
      const inv = res.value;
      flash(inv.approvalStatus === "pending" ? "Queued for approval." : `Invocation ${inv.status.replace(/_/g, " ")}.`);
      void refreshInvocations();
      if (inv.approvalStatus === "pending") setTab("queue");
    } else flash(res.error.message);
  }, [client, invArgs, invServer, invTool, project.id, projectContext, refreshInvocations]);

  const approveInv = useCallback(
    async (inv: McpInvocation) => {
      setBusyId(inv.id);
      const res = await client.approve(inv.id);
      setBusyId(null);
      if (res.ok) {
        flash(`Approved ${inv.toolName}.`);
        void refreshInvocations();
      }
    },
    [client, refreshInvocations],
  );

  const rejectInv = useCallback(
    async (inv: McpInvocation) => {
      setBusyId(inv.id);
      const res = await client.reject(inv.id, "Rejected from approval queue.");
      setBusyId(null);
      if (res.ok) {
        flash(`Rejected ${inv.toolName}.`);
        void refreshInvocations();
      }
    },
    [client, refreshInvocations],
  );

  const exportAudit = () => {
    const rows = ["timestamp,user,server,tool,requestedBy,approval,status,risk,argsHash"];
    const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
    for (const e of audit) rows.push([e.timestamp, e.userId, esc(e.serverName), e.toolName, e.requestedBy, e.approvalStatus, e.status, e.riskLevel, e.argumentsHash].join(","));
    downloadTextFile("mcp_audit_log.csv", rows.join("\n"), "text/csv");
  };

  const pendingCount = invocations.filter((i) => i.approvalStatus === "pending").length;
  const serverTools = toolsByServer[invServer] ?? [];

  const TABS: { id: Tab; label: string }[] = [
    { id: "servers", label: "Server Registry" },
    { id: "policies", label: "Tool Policies" },
    { id: "queue", label: `Approval Queue (${pendingCount})` },
    { id: "audit", label: "Audit Log" },
  ];

  return (
    <div className="space-y-4">
      <PanelHeader
        title="MCP Gateway"
        description="Controlled access from Bloomii's hardware agents to external MCP servers. Default deny, allow-lists, per-tool policies, approval for writes/high-risk, and full audit. Tool outputs are sanitized before reaching an LLM."
        actions={<Badge tone={enabled ? "green" : "slate"}><Network size={13} /> {enabled ? "Cloud on" : "Local-first (offline)"}</Badge>}
      />

      {!enabled && <Card className="border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">The MCP gateway needs the Azure cloud backbone. Enable cloud in the <strong>Cloud</strong> settings page.</Card>}
      <Card className="border-sky-200 bg-sky-50 p-3 text-xs text-sky-800"><ShieldCheck size={13} className="mr-1 inline" /> Public/community MCP servers must be reviewed before use. No arbitrary MCP access; no secrets in prompts or tool results.</Card>
      {toast && <div className="flex items-center gap-2 rounded-lg border border-greenhouse-200 bg-greenhouse-50 px-3 py-2 text-sm text-greenhouse-800"><CircleCheck size={15} /> {toast}</div>}

      <div className="flex flex-wrap gap-1.5">
        {TABS.map((t) => (
          <button key={t.id} onClick={() => setTab(t.id)} className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${tab === t.id ? "border-greenhouse-300 bg-greenhouse-50 text-greenhouse-800" : "border-greenhouse-100 bg-white text-slate-600 hover:bg-greenhouse-50"}`}>{t.label}</button>
        ))}
      </div>

      {tab === "servers" && (
        <div className="space-y-4">
          <SectionCard title="Test a tool call" description="Exercise the gateway. Reads run immediately; writes/high-risk are queued for approval.">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="Server"><Select value={invServer} onChange={setInvServer} options={servers.map((s) => ({ value: s.id, label: s.name }))} /></Field>
              <Field label="Tool"><Select value={invTool} onChange={setInvTool} options={(serverTools.length ? serverTools : [{ name: invTool }]).map((t) => ({ value: t.name, label: t.name }))} /></Field>
            </div>
            <Field label="Arguments (JSON)"><TextArea rows={2} value={invArgs} onChange={(e) => setInvArgs(e.target.value)} placeholder='{"title": "…"}' /></Field>
            <div className="mt-2 flex items-center gap-2">
              <Button variant="primary" onClick={testInvoke} disabled={!enabled}><Play size={14} /> Invoke via gateway</Button>
              <Button variant="ghost" onClick={() => { if (!toolsByServer[invServer]) { const s = servers.find((x) => x.id === invServer); if (s) void loadTools(s); } }}>Load tools</Button>
              <Button variant="ghost" onClick={refreshServers} disabled={loadingTools !== null}><RefreshCw size={14} /> Refresh</Button>
            </div>
          </SectionCard>
          <McpServerRegistry servers={servers} toolsByServer={toolsByServer} loadingTools={loadingTools} onToggle={toggleServer} onLoadTools={loadTools} onSelectServer={openPolicies} />
        </div>
      )}

      {tab === "policies" && (
        selectedServer ? (
          <McpToolPolicyEditor serverName={selectedServer.name} policies={policies} onPatch={patchPolicy} />
        ) : (
          <Card className="p-4"><p className="text-sm text-slate-500">Select "Edit policies" on a server in the registry.</p></Card>
        )
      )}

      {tab === "queue" && <McpInvocationReview invocations={invocations} busyId={busyId} onApprove={approveInv} onReject={rejectInv} />}

      {tab === "audit" && <McpAuditLog events={audit} statusFilter={statusFilter} onStatusFilter={setStatusFilter} onExport={exportAudit} />}

      {loadingTools !== null && <div className="flex items-center gap-2 text-xs text-slate-400"><Loader2 size={13} className="animate-spin" /> loading…</div>}
    </div>
  );
}
