import { useCallback, useEffect, useMemo, useState } from "react";
import {
  LayoutGrid,
  Activity,
  Library,
  Inbox,
  Cloud,
  Plug,
  Package,
  RefreshCw,
  ShieldOff,
  CircleCheck,
  CircleDashed,
  CircleAlert,
} from "lucide-react";
import { PanelHeader, Card, Badge, Button } from "@/components/ui";
import { useProjectStore } from "@/store/useProjectStore";
import { useCockpitInput } from "@/components/shared/useCockpitInput";
import { downloadTextFile, makeFilename } from "@/lib/export";
import { generateFullExecutionPackBundle } from "@/lib/cockpit";
import { CloudClient, type CloudArtifact, type CloudStatus } from "@/lib/cloud";
import { McpClient, type McpAuditEvent, type McpInvocation } from "@/lib/mcp";
import {
  buildFullCloudExecutionPack,
  buildLocalAiSuggestions,
  buildLocalArtifactInventory,
  computePlatformReadiness,
  deriveLocalSignals,
  mcpInvocationToJob,
  PLATFORM_MODE_LABELS,
  PLATFORM_MODE_TONE,
  READINESS_STATE_LABELS,
  READINESS_STATE_TONE,
  type PlatformCategory,
  type PlatformCategoryGroup,
  type PlatformReadinessState,
  type UnifiedArtifact,
} from "@/lib/platform";
import { UnifiedJobMonitor } from "./UnifiedJobMonitor";
import { UnifiedArtifactLibrary } from "./UnifiedArtifactLibrary";
import { AiSuggestionsInbox } from "./AiSuggestionsInbox";
import { AzureSetupWizard } from "./AzureSetupWizard";
import { McpSetupWizard } from "./McpSetupWizard";

type Tab = "status" | "jobs" | "artifacts" | "suggestions" | "azure" | "mcp" | "export";

const TABS: { id: Tab; label: string; icon: typeof LayoutGrid }[] = [
  { id: "status", label: "Cloud Intelligence", icon: LayoutGrid },
  { id: "jobs", label: "Jobs", icon: Activity },
  { id: "artifacts", label: "Artifacts", icon: Library },
  { id: "suggestions", label: "AI Inbox", icon: Inbox },
  { id: "azure", label: "Azure Setup", icon: Cloud },
  { id: "mcp", label: "MCP Setup", icon: Plug },
  { id: "export", label: "Cloud Pack", icon: Package },
];

const GROUP_LABELS: Record<PlatformCategoryGroup, string> = {
  engineering: "Engineering core",
  connection: "Connection",
  data: "Data plane",
  ai: "AI capabilities",
  gateway: "Gateway",
  governance: "Governance",
};

const GROUP_ORDER: PlatformCategoryGroup[] = ["engineering", "connection", "data", "ai", "gateway", "governance"];

function StateIcon({ state }: { state: PlatformReadinessState }) {
  if (state === "ready") return <CircleCheck size={15} className="text-greenhouse-600" />;
  if (state === "error" || state === "not_configured") return <CircleDashed size={15} className="text-slate-300" />;
  return <CircleAlert size={15} className="text-amber-600" />;
}

const CLOUD_ARTIFACT_KIND: Record<string, UnifiedArtifact["kind"]> = {
  datasheet: "datasheet",
  expert_feedback: "expert_feedback_doc",
  test_report: "test_log",
  firmware: "firmware_file",
  manufacturing_pack: "manufacturing_pack",
};

function mapCloudArtifact(a: CloudArtifact): UnifiedArtifact {
  const status: UnifiedArtifact["status"] = a.indexedStatus === "indexed" ? "indexed" : a.parsedStatus === "parsed" ? "parsed" : "synced";
  return {
    id: a.id,
    kind: CLOUD_ARTIFACT_KIND[a.artifactType] ?? "generated_export",
    name: a.filename,
    status,
    origin: "cloud",
    detail: `${a.artifactType} · rev ${a.sourceRevision}`,
    sizeBytes: null,
    updatedAt: a.createdAt,
  };
}

/**
 * Platform Status Page — the unified cloud-powered hardware-intelligence hub.
 *
 * One coherent place for: live cloud intelligence status, the unified job
 * monitor, the unified artifact library, the AI suggestions inbox, the Azure +
 * MCP setup wizards, and the full cloud execution pack export. Local-first
 * always works; the cloud only adds intelligence, never authority.
 */
export function PlatformStatusPage() {
  const cloudConfig = useProjectStore((s) => s.cloudConfig);
  const setCloudConfig = useProjectStore((s) => s.setCloudConfig);
  const project = useProjectStore((s) => s.project);
  const input = useCockpitInput();

  const client = useMemo(() => new CloudClient({ config: cloudConfig }), [cloudConfig]);
  const mcpClient = useMemo(() => new McpClient({ config: cloudConfig }), [cloudConfig]);
  const cloudEnabled = cloudConfig.enabled && cloudConfig.backendUrl.trim().length > 0;

  const [tab, setTab] = useState<Tab>("status");
  const [status, setStatus] = useState<CloudStatus | null>(null);
  const [loading, setLoading] = useState(false);
  const [exportMsg, setExportMsg] = useState("");

  const now = new Date().toISOString();
  const signals = useMemo(() => deriveLocalSignals(input), [input]);
  const localArtifacts = useMemo(() => buildLocalArtifactInventory(input, now), [input, now]);
  const localSuggestions = useMemo(() => buildLocalAiSuggestions(signals, now), [signals, now]);

  const readiness = useMemo(
    () => computePlatformReadiness({ cloudEnabled, backendUrl: cloudConfig.backendUrl, status, signals, now }),
    [cloudEnabled, cloudConfig.backendUrl, status, signals, now],
  );

  const refreshStatus = useCallback(async () => {
    if (!cloudEnabled) {
      setStatus(null);
      return;
    }
    setLoading(true);
    const res = await client.status();
    if (res.ok) setStatus(res.value);
    setLoading(false);
  }, [client, cloudEnabled]);

  useEffect(() => {
    void refreshStatus();
  }, [refreshStatus]);

  const exportCloudPack = useCallback(async () => {
    setExportMsg("Building full cloud execution pack…");
    let artifacts: UnifiedArtifact[] = [...localArtifacts];
    let invocations: McpInvocation[] = [];
    let audit: McpAuditEvent[] = [];
    if (cloudEnabled) {
      const [aRes, iRes, auRes] = await Promise.all([
        client.listArtifacts(project.id),
        mcpClient.listInvocations(project.id),
        mcpClient.audit({ projectId: project.id }),
      ]);
      if (aRes.ok) artifacts = [...aRes.value.map(mapCloudArtifact), ...localArtifacts];
      if (iRes.ok) invocations = iRes.value;
      if (auRes.ok) audit = auRes.value;
    }
    const jobs = invocations.map(mcpInvocationToJob);
    const pack = buildFullCloudExecutionPack({
      projectName: project.projectName,
      revision: project.revision,
      generatedAt: new Date().toISOString(),
      localExecutionPack: generateFullExecutionPackBundle(input),
      readiness,
      cloudStatus: status,
      artifacts,
      jobs,
      invocations,
      auditEvents: audit,
      aiSuggestions: localSuggestions,
    });
    downloadTextFile(makeFilename(project, "full_cloud_execution_pack", "md"), pack.document, "text/markdown");
    downloadTextFile(makeFilename(project, "full_cloud_execution_pack_manifest", "json"), JSON.stringify(pack.manifest, null, 2), "application/json");
    setExportMsg(`Exported full cloud execution pack (${pack.manifest.sections.filter((s) => s.available).length} of ${pack.manifest.sections.length} sections populated) + manifest.`);
  }, [cloudEnabled, client, mcpClient, project, input, readiness, status, localArtifacts, localSuggestions]);

  const grouped = GROUP_ORDER.map((g) => ({ group: g, items: readiness.categories.filter((c) => c.group === g) })).filter((x) => x.items.length);

  return (
    <div className="space-y-4">
      <PanelHeader
        title="Cloud Platform"
        description="One cloud-powered hardware-intelligence system: live cloud status, jobs, artifacts, AI suggestions, setup wizards, and the full cloud execution pack. Local-first always works."
        actions={
          <div className="flex items-center gap-2">
            <Badge tone={PLATFORM_MODE_TONE[readiness.mode]}>{PLATFORM_MODE_LABELS[readiness.mode]}</Badge>
            <Button onClick={refreshStatus} disabled={!cloudEnabled}>
              <RefreshCw size={13} className={loading ? "animate-spin" : ""} /> Refresh
            </Button>
          </div>
        }
      />

      {/* Mode banner */}
      <div className={`rounded-2xl bg-gradient-to-br ${readiness.mode === "cloud_powered" ? "from-greenhouse-600 to-greenhouse-700" : readiness.mode === "cloud_degraded" ? "from-amber-500 to-amber-600" : "from-sky-600 to-sky-700"} p-5 text-white shadow-card`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-xs font-medium uppercase tracking-wide text-white/70">Platform mode</div>
            <h2 className="mt-0.5 text-xl font-bold">{PLATFORM_MODE_LABELS[readiness.mode]}</h2>
            <p className="mt-1 max-w-2xl text-sm text-white/90">
              {readiness.mode === "local_first"
                ? "Running fully on-device. Deterministic engineering works offline; connect Azure to add cloud intelligence."
                : `Connected to ${readiness.environment} · auth ${readiness.authMode}${readiness.signedInUser ? ` · ${readiness.signedInUser}` : ""}.`}
            </p>
          </div>
          <div className="text-right">
            <div className="text-3xl font-bold">{readiness.score}%</div>
            <div className="text-[11px] text-white/70">platform capability online</div>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1 rounded-full bg-white/25 px-2.5 py-1"><ShieldOff size={12} /> AI proposes · humans approve · not manufacturing-ready</span>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-1 border-b border-greenhouse-100">
        {TABS.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`-mb-px flex items-center gap-1.5 border-b-2 px-3 py-2 text-sm font-medium transition-colors ${active ? "border-greenhouse-600 text-greenhouse-800" : "border-transparent text-slate-500 hover:text-slate-700"}`}
            >
              <Icon size={15} /> {t.label}
            </button>
          );
        })}
      </div>

      {tab === "status" && (
        <div className="space-y-4">
          {/* Nine headline statuses */}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {readiness.headline.map((h) => (
              <Card key={h.key} className="flex items-center gap-2 p-3">
                <StateIcon state={h.state} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium text-slate-700">{h.label}</span>
                    <Badge tone={READINESS_STATE_TONE[h.state]}>{READINESS_STATE_LABELS[h.state]}</Badge>
                  </div>
                  <p className="truncate text-[11px] text-slate-500">{h.detail}</p>
                </div>
              </Card>
            ))}
          </div>

          {/* Full category breakdown */}
          {grouped.map(({ group, items }) => (
            <Card key={group} className="p-4">
              <h3 className="mb-2 text-sm font-semibold text-slate-700">{GROUP_LABELS[group]}</h3>
              <ul className="space-y-1.5">
                {items.map((c: PlatformCategory) => (
                  <li key={c.id} className="flex items-start gap-2 rounded-lg border border-greenhouse-50 px-3 py-2">
                    <StateIcon state={c.state} />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-medium text-slate-700">{c.label}</span>
                        <Badge tone="slate">{c.mode}</Badge>
                        <Badge tone={READINESS_STATE_TONE[c.state]}>{READINESS_STATE_LABELS[c.state]}</Badge>
                      </div>
                      <p className="text-[11px] text-slate-500">{c.detail}</p>
                      {c.remediation && <p className="text-[11px] text-sky-700">→ {c.remediation}</p>}
                    </div>
                  </li>
                ))}
              </ul>
            </Card>
          ))}
        </div>
      )}

      {tab === "jobs" && <UnifiedJobMonitor mcpClient={mcpClient} cloudEnabled={cloudEnabled} projectId={project.id} />}
      {tab === "artifacts" && <UnifiedArtifactLibrary localArtifacts={localArtifacts} cloudEnabled={cloudEnabled} client={client} projectId={project.id} />}
      {tab === "suggestions" && <AiSuggestionsInbox seedSuggestions={localSuggestions} cloudEnabled={cloudEnabled} client={client} />}
      {tab === "azure" && <AzureSetupWizard client={client} cloudConfig={cloudConfig} setCloudConfig={setCloudConfig} />}
      {tab === "mcp" && <McpSetupWizard mcpClient={mcpClient} cloudEnabled={cloudEnabled} projectId={project.id} />}

      {tab === "export" && (
        <Card className="p-4">
          <h3 className="mb-1 flex items-center gap-1.5 text-sm font-semibold text-slate-700">
            <Package size={15} className="text-greenhouse-600" /> Full cloud execution pack
          </h3>
          <p className="mb-2 text-[11px] text-slate-500">
            One bundle combining the local execution pack, cloud knowledge + indexed artifact manifests, agent / datasheet / feedback / test-intelligence reports, AI-enhanced FMEA suggestions, an MCP audit summary, and a cloud readiness + cost/security summary. Works offline (cloud sections are simply omitted). NOT a manufacturing-ready release.
          </p>
          <Button variant="primary" onClick={exportCloudPack}>
            <Package size={14} /> Build full cloud execution pack + manifest
          </Button>
          {exportMsg && <p className="mt-2 text-xs text-greenhouse-700">{exportMsg}</p>}
        </Card>
      )}
    </div>
  );
}
