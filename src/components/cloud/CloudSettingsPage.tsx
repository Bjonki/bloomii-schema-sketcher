import { useCallback, useMemo, useState } from "react";
import { Cloud, CloudOff, Loader2, Download, RefreshCw, UploadCloud, ShieldCheck } from "lucide-react";
import { PanelHeader, Card, SectionCard, Field, TextInput, Toggle, Button, Badge, NumField, type Tone } from "@/components/ui";
import { useProjectStore } from "@/store/useProjectStore";
import {
  CloudClient,
  buildCloudManifest,
  decideSync,
  manifestToJson,
  canPush,
  type CloudManifest,
  type CloudProject,
  type CloudStatus,
  type CloudSyncDecision,
  type AiProvenance,
} from "@/lib/cloud";
import { downloadTextFile, copyToClipboard } from "@/lib/export/exportTypes";
import { CloudStatusPanel } from "./CloudStatusPanel";
import { CloudJobMonitor } from "./CloudJobMonitor";
import { AiSourceBadge } from "@/components/common/AiSourceBadge";

type Tab = "connection" | "sync" | "jobs" | "readiness";

const SYNC_TONE: Record<CloudSyncDecision["status"], Tone> = {
  local_only: "slate",
  synced: "green",
  local_newer: "blue",
  cloud_newer: "amber",
  conflict: "red",
  unknown: "slate",
};

/**
 * Cloud settings + control surface. Local-first: nothing here runs unless the
 * user explicitly enables cloud and provides a backend URL. No Azure secrets
 * are ever entered or stored here — only the backend URL and an owner id.
 */
export function CloudSettingsPage() {
  const cloudConfig = useProjectStore((s) => s.cloudConfig);
  const setCloudConfig = useProjectStore((s) => s.setCloudConfig);
  const resetCloudConfig = useProjectStore((s) => s.resetCloudConfig);
  const project = useProjectStore((s) => s.project);

  const [tab, setTab] = useState<Tab>("connection");
  const [testing, setTesting] = useState(false);
  const [status, setStatus] = useState<CloudStatus | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [cloudProject, setCloudProject] = useState<CloudProject | null>(null);
  const [pushing, setPushing] = useState(false);
  const [pushMsg, setPushMsg] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [verifyProvenance, setVerifyProvenance] = useState<AiProvenance | null>(null);
  const [verifyError, setVerifyError] = useState<string | null>(null);

  // The client never receives Azure secrets; the token provider hook would
  // supply a short-lived user token (MSAL) in a real deployment.
  const client = useMemo(
    () => new CloudClient({ config: cloudConfig }),
    [cloudConfig],
  );

  const manifest: CloudManifest = useMemo(
    () =>
      buildCloudManifest(
        project,
        cloudConfig.ownerId,
        [
          {
            filename: `${project.projectName.replace(/\s+/g, "_")}_project.json`,
            artifactType: "other",
            content: JSON.stringify(project),
            contentType: "application/json",
          },
          {
            filename: "hardware_brief.md",
            artifactType: "hardware_brief",
            content: `# ${project.productName}\n\n${project.description}\n\n${project.productContext}`,
            contentType: "text/markdown",
          },
        ],
        new Date().toISOString(),
      ),
    [project, cloudConfig.ownerId],
  );

  const syncDecision: CloudSyncDecision = useMemo(
    () => decideSync(project.updatedAt, cloudProject),
    [project.updatedAt, cloudProject],
  );

  const testConnection = useCallback(async () => {
    setTesting(true);
    setStatusError(null);
    const health = await client.health();
    if (!health.ok) {
      setStatus(null);
      setStatusError(health.error.message);
      setTesting(false);
      return;
    }
    const st = await client.status();
    if (st.ok) setStatus(st.value);
    else setStatusError(st.error.message);
    // Best-effort: look for an existing cloud project to compute sync state.
    const cp = await client.getProject(project.id);
    setCloudProject(cp.ok ? cp.value : null);
    setTesting(false);
  }, [client, project.id]);

  const verifyAi = useCallback(async () => {
    setVerifying(true);
    setVerifyError(null);
    setVerifyProvenance(null);
    const res = await client.verifyAi(cloudConfig.requireLiveAi);
    if (res.ok) setVerifyProvenance(res.value);
    else setVerifyError(res.error.message);
    setVerifying(false);
  }, [client, cloudConfig.requireLiveAi]);

  const pushProject = useCallback(async () => {
    setPushing(true);
    setPushMsg(null);
    const res = await client.syncProject({
      localProjectId: project.id,
      name: project.projectName,
      revision: project.revision,
      ownerId: cloudConfig.ownerId,
      schemaVersion: project.schemaVersion,
      localUpdatedAt: project.updatedAt,
      metadata: { lifecycleStage: project.lifecycleStage },
    });
    if (res.ok) {
      setCloudProject(res.value);
      setPushMsg("Project metadata pushed to cloud.");
    } else {
      setPushMsg(`Push failed: ${res.error.message}`);
    }
    setPushing(false);
  }, [client, cloudConfig.ownerId, project]);

  const exportManifest = useCallback(() => {
    downloadTextFile("bloomii_cloud_manifest.json", manifestToJson(manifest), "application/json");
  }, [manifest]);

  const enabled = cloudConfig.enabled && cloudConfig.backendUrl.trim().length > 0;

  const readinessChecks = useMemo(
    () => [
      { label: "Cloud enabled", ok: cloudConfig.enabled },
      { label: "Backend URL set", ok: cloudConfig.backendUrl.trim().length > 0 },
      { label: "Owner / tenant boundary set", ok: cloudConfig.ownerId.trim().length > 0 },
      { label: "Backend reachable", ok: status?.backend === "ok" },
      { label: "Cost warning enabled", ok: cloudConfig.costWarningEnabled },
    ],
    [cloudConfig, status],
  );

  return (
    <div className="space-y-4">
      <PanelHeader
        title="Cloud"
        description="Optional Azure backbone for artifact storage, hybrid retrieval, and hardware-intelligence agents. The app stays fully local-first — cloud is explicit and never required."
        actions={
          <Badge tone={enabled ? "green" : "slate"}>
            {enabled ? <Cloud size={13} /> : <CloudOff size={13} />}
            {enabled ? "Cloud on" : "Local-first (offline)"}
          </Badge>
        }
      />

      <div className="flex flex-wrap gap-1.5">
        {(["connection", "sync", "jobs", "readiness"] as Tab[]).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`rounded-lg border px-3 py-1.5 text-xs font-medium capitalize transition-colors ${
              tab === t ? "border-greenhouse-300 bg-greenhouse-50 text-greenhouse-800" : "border-greenhouse-100 bg-white text-slate-600 hover:bg-greenhouse-50"
            }`}
          >
            {t === "jobs" ? "AI Jobs" : t}
          </button>
        ))}
      </div>

      {tab === "connection" && (
        <div className="space-y-4">
          <SectionCard title="Connection settings" description="Stored only in your browser. No Azure keys or client secrets are ever entered here.">
            <div className="space-y-3">
              <Toggle
                checked={cloudConfig.enabled}
                onChange={(v) => setCloudConfig({ enabled: v })}
                label="Enable cloud features"
                hint="When off, every cloud action is disabled and the app is fully offline."
              />
              <Field label="Backend API URL" hint="e.g. https://bloomii-api.azurewebsites.net — the backend owns all Azure credentials.">
                <TextInput
                  value={cloudConfig.backendUrl}
                  onChange={(e) => setCloudConfig({ backendUrl: e.target.value })}
                  placeholder="https://…"
                />
              </Field>
              <Field label="Owner / tenant id" hint="Scopes your projects on the backend (project boundary).">
                <TextInput value={cloudConfig.ownerId} onChange={(e) => setCloudConfig({ ownerId: e.target.value })} />
              </Field>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <NumField label="Max upload size" unit="MB" value={cloudConfig.maxUploadMb} onChange={(v) => setCloudConfig({ maxUploadMb: v })} step={1} />
              </div>
              <Toggle
                checked={cloudConfig.costWarningEnabled}
                onChange={(v) => setCloudConfig({ costWarningEnabled: v })}
                label="Warn before paid AI / ingestion jobs"
                hint="Recommended. Shows a confirmation before any billable Azure OpenAI / ingestion call."
              />
              <Toggle
                checked={cloudConfig.requireLiveAi}
                onChange={(v) => setCloudConfig({ requireLiveAi: v })}
                label="Require live AI (no silent fallback)"
                hint="When on, AI answers must come from a live Azure model. If the model is unavailable the app shows an error instead of deterministic fallback text."
              />
              <Toggle
                checked={cloudConfig.autoPollJobs}
                onChange={(v) => setCloudConfig({ autoPollJobs: v })}
                label="Auto-poll running jobs"
                hint="Refresh job progress automatically while the monitor is open."
              />
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <Button variant="primary" onClick={testConnection} disabled={!cloudConfig.enabled || testing}>
                  {testing ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}
                  {testing ? "Testing…" : "Test connection"}
                </Button>
                <Button variant="ghost" onClick={verifyAi} disabled={!cloudConfig.enabled || verifying}>
                  {verifying ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}
                  {verifying ? "Verifying…" : "Verify live AI"}
                </Button>
                <Button variant="ghost" onClick={resetCloudConfig}>Reset</Button>
              </div>
              {verifyProvenance && <AiSourceBadge provenance={verifyProvenance} className="mt-1" />}
              {verifyError && <p className="text-xs text-red-600">Verify failed: {verifyError}</p>}
              {statusError && <p className="text-xs text-red-600">{statusError}</p>}
            </div>
          </SectionCard>

          <CloudStatusPanel
            status={status}
            loading={testing}
            offlineReason={!cloudConfig.enabled ? "Cloud is disabled in settings." : undefined}
          />
        </div>
      )}

      {tab === "sync" && (
        <div className="space-y-4">
          <SectionCard
            title="Project sync"
            description="Explicit, non-destructive sync. Conflicts require a manual merge — nothing is overwritten automatically."
            actions={<Badge tone={SYNC_TONE[syncDecision.status]}>{syncDecision.status.replace("_", " ")}</Badge>}
          >
            <p className="text-sm text-slate-600">{syncDecision.recommendation}</p>
            <div className="mt-2 grid grid-cols-2 gap-2 text-[11px] text-slate-500 sm:grid-cols-3">
              <div>Local updated<br /><span className="font-medium text-slate-700">{project.updatedAt}</span></div>
              <div>Cloud updated<br /><span className="font-medium text-slate-700">{syncDecision.cloudUpdatedAt ?? "—"}</span></div>
              <div>Last synced<br /><span className="font-medium text-slate-700">{syncDecision.lastSyncedAt ?? "—"}</span></div>
            </div>
            {syncDecision.requiresManualMerge && (
              <div className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                Both local and cloud changed since the last sync. Export both, merge manually, then push. Automatic overwrite is intentionally blocked.
              </div>
            )}
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Button variant="primary" onClick={pushProject} disabled={!enabled || pushing || !canPush(syncDecision)}>
                {pushing ? <Loader2 size={14} className="animate-spin" /> : <UploadCloud size={14} />}
                Push to cloud
              </Button>
              <Button variant="ghost" onClick={exportManifest}>
                <Download size={14} />
                Export cloud manifest
              </Button>
              <Button variant="ghost" onClick={() => void copyToClipboard(manifestToJson(manifest))}>
                Copy manifest JSON
              </Button>
            </div>
            {pushMsg && <p className="mt-2 text-xs text-slate-600">{pushMsg}</p>}
          </SectionCard>

          <SectionCard title="Cloud manifest preview" description={`${manifest.totalArtifacts} artifact(s) · ${(manifest.totalSizeBytes / 1024).toFixed(1)} KB · revision ${manifest.revision}`}>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-greenhouse-100 text-slate-500">
                    <th className="py-1.5 pr-3">Artifact</th>
                    <th className="py-1.5 pr-3">Type</th>
                    <th className="py-1.5 pr-3">Hash</th>
                    <th className="py-1.5 pr-3">Size</th>
                  </tr>
                </thead>
                <tbody>
                  {manifest.artifacts.map((a) => (
                    <tr key={a.filename} className="border-b border-greenhouse-50">
                      <td className="py-1.5 pr-3 font-medium text-slate-700">{a.filename}</td>
                      <td className="py-1.5 pr-3 text-slate-500">{a.artifactType}</td>
                      <td className="py-1.5 pr-3 font-mono text-slate-400">{a.hash}</td>
                      <td className="py-1.5 pr-3 text-slate-500">{(a.sizeBytes / 1024).toFixed(1)} KB</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-2 text-[11px] text-slate-400">{manifest.disclaimer}</p>
          </SectionCard>
        </div>
      )}

      {tab === "jobs" && (
        <CloudJobMonitor
          client={client}
          enabled={enabled}
          projectId={project.id}
          revisionId={project.revision}
          costWarning={cloudConfig.costWarningEnabled}
        />
      )}

      {tab === "readiness" && (
        <SectionCard title="Cloud readiness check" description="Verify the cloud backbone is configured before running jobs.">
          <ul className="space-y-1.5">
            {readinessChecks.map((c) => (
              <li key={c.label} className="flex items-center gap-2 rounded-lg border border-greenhouse-100 bg-white px-3 py-2 text-sm">
                <ShieldCheck size={15} className={c.ok ? "text-greenhouse-600" : "text-slate-300"} />
                <span className={c.ok ? "text-slate-700" : "text-slate-400"}>{c.label}</span>
                <span className="ml-auto">
                  <Badge tone={c.ok ? "green" : "slate"}>{c.ok ? "ready" : "pending"}</Badge>
                </span>
              </li>
            ))}
          </ul>
          <Card className="mt-3 border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
            Cost control: paid Azure services (OpenAI/Foundry, Document Intelligence, AI Search, App Insights) are only touched from the
            backend and only when you explicitly run a job. Keep the cost warning on and review the backend cost-control notes.
          </Card>
        </SectionCard>
      )}
    </div>
  );
}
