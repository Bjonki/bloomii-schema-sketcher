import { useCallback, useEffect, useState } from "react";
import { CircleCheck, CircleDashed, Loader2, ChevronLeft, ChevronRight, Plug, Play, ShieldCheck } from "lucide-react";
import { Card, Badge, Button } from "@/components/ui";
import type { McpClient, McpServerConfig, McpToolDescriptor, ServerType } from "@/lib/mcp";

const STEP_TITLES = [
  "Enable gateway",
  "Add Azure MCP server",
  "Discover tools",
  "Apply safe default policies",
  "Add GitHub MCP (optional)",
  "Add Custom Bloomii MCP",
  "Review approval policy",
  "Test a read-only tool",
  "Finish",
];

/**
 * MCP Setup Wizard — brings the secure gateway online safely.
 * DEFAULT DENY is already in force; this wizard only enables allow-listed,
 * read-only servers and verifies one read-only tool call. Nothing is granted
 * write access without an explicit per-tool policy + approval.
 */
export function McpSetupWizard({
  mcpClient,
  cloudEnabled,
  projectId,
}: {
  mcpClient: McpClient;
  cloudEnabled: boolean;
  projectId: string;
}) {
  const [step, setStep] = useState(0);
  const [servers, setServers] = useState<McpServerConfig[]>([]);
  const [tools, setTools] = useState<McpToolDescriptor[]>([]);
  const [busy, setBusy] = useState(false);
  const [testResult, setTestResult] = useState("");
  const [note, setNote] = useState("");

  const refresh = useCallback(async () => {
    if (!cloudEnabled) return;
    const res = await mcpClient.listServers();
    if (res.ok) setServers(res.value);
    else setNote(res.error.message);
  }, [mcpClient, cloudEnabled]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const byType = (t: ServerType) => servers.find((s) => s.serverType === t);

  const enableServer = useCallback(
    async (t: ServerType) => {
      const srv = byType(t);
      if (!srv) {
        setNote(`No ${t} server is seeded in the registry.`);
        return;
      }
      setBusy(true);
      const res = await mcpClient.patchServer(srv.id, { enabled: true, defaultPermission: "read_only" });
      setBusy(false);
      if (res.ok) {
        setNote(`${srv.name} enabled (read-only).`);
        void refresh();
      } else setNote(res.error.message);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [mcpClient, servers, refresh],
  );

  const discover = useCallback(async () => {
    const srv = byType("azure");
    if (!srv) return;
    setBusy(true);
    const res = await mcpClient.getServerTools(srv.id);
    setBusy(false);
    if (res.ok) setTools(res.value);
    else setNote(res.error.message);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mcpClient, servers]);

  const testTool = useCallback(async () => {
    const srv = byType("custom_bloomii");
    if (!srv) {
      setNote("Custom Bloomii MCP server not found.");
      return;
    }
    setBusy(true);
    const res = await mcpClient.invoke({
      projectId,
      serverId: srv.id,
      toolName: "get_current_revision",
      arguments: {},
      reason: "MCP setup wizard — read-only verification",
      requestedBy: "user",
    });
    setBusy(false);
    if (res.ok) setTestResult(`${res.value.status} · ${res.value.resultSummary || "read-only call accepted"}`);
    else setTestResult(`Error: ${res.error.message}`);
  }, [mcpClient, servers, projectId]);

  const azure = byType("azure");
  const github = byType("github");
  const bloomii = byType("custom_bloomii");

  if (!cloudEnabled) {
    return (
      <Card className="p-4">
        <h3 className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-slate-700">
          <Plug size={15} className="text-greenhouse-600" /> MCP setup
        </h3>
        <p className="rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-xs text-sky-800">
          Connect the Azure backend first (Azure Setup Wizard). The MCP gateway runs on the backend and is DEFAULT DENY until you enable specific servers.
        </p>
      </Card>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[220px_1fr]">
      <Card className="p-3">
        <h3 className="mb-2 flex items-center gap-1.5 px-1 text-sm font-semibold text-slate-700">
          <Plug size={15} className="text-greenhouse-600" /> MCP setup
        </h3>
        <ol className="space-y-0.5">
          {STEP_TITLES.map((t, i) => {
            const active = i === step;
            return (
              <li key={t}>
                <button
                  onClick={() => setStep(i)}
                  className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs ${active ? "bg-greenhouse-50 font-semibold text-greenhouse-800" : "text-slate-600 hover:bg-slate-50"}`}
                >
                  <CircleDashed size={14} className={active ? "text-greenhouse-600" : "text-slate-300"} />
                  <span>
                    {i + 1}. {t}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </Card>

      <Card className="p-4">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-700">
            Step {step + 1}: {STEP_TITLES[step]}
          </h3>
          <Badge tone="slate">{step + 1} / 9</Badge>
        </div>

        <div className="min-h-[150px] text-sm text-slate-600">
          {step === 0 && (
            <p className="rounded-lg border border-greenhouse-100 bg-greenhouse-50 px-3 py-2 text-xs text-greenhouse-800">
              The gateway is active on the backend and enforces DEFAULT DENY: no tool runs unless its server is enabled and the tool is allow-listed. You will enable only read-only servers here.
            </p>
          )}

          {step === 1 && (
            <div className="space-y-3">
              <p>Enable the Azure MCP server (read-only). It exposes read-only Azure resource lookups for hardware research.</p>
              <div className="flex items-center gap-2">
                <Button variant="primary" onClick={() => enableServer("azure")} disabled={busy || !azure}>
                  {busy ? <Loader2 size={13} className="animate-spin" /> : <ShieldCheck size={13} />} Enable Azure MCP (read-only)
                </Button>
                {azure && <Badge tone={azure.enabled ? "green" : "slate"}>{azure.enabled ? "enabled" : "disabled"}</Badge>}
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-3">
              <p>Discover the tools the Azure server exposes. Discovery is read-only.</p>
              <Button variant="primary" onClick={discover} disabled={busy || !azure}>
                {busy ? <Loader2 size={13} className="animate-spin" /> : <Play size={13} />} Discover tools
              </Button>
              {tools.length > 0 && (
                <ul className="space-y-1">
                  {tools.slice(0, 8).map((t) => (
                    <li key={t.name} className="flex items-center gap-2 text-xs">
                      <Badge tone={t.writeOperation ? "amber" : "green"}>{t.writeOperation ? "write" : "read"}</Badge>
                      <span className="font-medium text-slate-700">{t.name}</span>
                      <span className="text-slate-400">{t.description}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {step === 3 && (
            <p className="rounded-lg border border-greenhouse-100 bg-slate-50 px-3 py-2 text-xs">
              Safe defaults are already applied: read-only tools are allowed, write tools require an explicit per-tool policy and human approval, and results are sanitized (secrets redacted). No further action needed.
            </p>
          )}

          {step === 4 && (
            <div className="space-y-3">
              <p>Optionally enable the GitHub MCP server (read-only) for referencing public hardware repos. This is a community/public server — review before enabling.</p>
              <div className="flex items-center gap-2">
                <Button onClick={() => enableServer("github")} disabled={busy || !github}>
                  Enable GitHub MCP (read-only)
                </Button>
                {github && <Badge tone={github.enabled ? "green" : "slate"}>{github.enabled ? "enabled" : "disabled"}</Badge>}
              </div>
            </div>
          )}

          {step === 5 && (
            <div className="space-y-3">
              <p>Enable the Custom Bloomii MCP server. It exposes hardware-only, proposal-only tools grounded in your current project (revision, FMEA, traceability, PCB constraints, test plan).</p>
              <div className="flex items-center gap-2">
                <Button variant="primary" onClick={() => enableServer("custom_bloomii")} disabled={busy || !bloomii}>
                  {busy ? <Loader2 size={13} className="animate-spin" /> : <ShieldCheck size={13} />} Enable Custom Bloomii MCP
                </Button>
                {bloomii && <Badge tone={bloomii.enabled ? "green" : "slate"}>{bloomii.enabled ? "enabled" : "disabled"}</Badge>}
              </div>
            </div>
          )}

          {step === 6 && (
            <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
              Approval policy: any write or high-risk tool call is queued for human approval before it runs, is fully audited, and its output is sanitized. Bloomii write tools are proposal-only — they never mutate your design directly.
            </p>
          )}

          {step === 7 && (
            <div className="space-y-3">
              <p>Verify the gateway with one read-only Bloomii tool call (get current revision). This exercises policy + audit without any write.</p>
              <Button variant="primary" onClick={testTool} disabled={busy || !bloomii}>
                {busy ? <Loader2 size={13} className="animate-spin" /> : <Play size={13} />} Test read-only tool
              </Button>
              {testResult && <p className="rounded-lg border border-greenhouse-100 bg-slate-50 px-3 py-2 text-xs text-slate-600">{testResult}</p>}
            </div>
          )}

          {step === 8 && (
            <div className="space-y-1">
              <p className="flex items-center gap-1.5 text-greenhouse-700"><CircleCheck size={16} /> MCP gateway configured.</p>
              <p className="text-xs">Enabled servers are read-only and allow-listed. Manage per-tool policies and the approval queue in MCP Gateway settings.</p>
            </div>
          )}
        </div>

        <div className="mt-4 flex items-center justify-between border-t border-greenhouse-100 pt-3">
          <Button onClick={() => setStep(Math.max(0, step - 1))} disabled={step === 0}>
            <ChevronLeft size={14} /> Back
          </Button>
          {step < 8 ? (
            <Button variant="primary" onClick={() => setStep(step + 1)}>
              Next <ChevronRight size={14} />
            </Button>
          ) : (
            <Badge tone="green">Done</Badge>
          )}
        </div>
        {note && <p className="mt-2 text-xs text-slate-500">{note}</p>}
      </Card>
    </div>
  );
}
