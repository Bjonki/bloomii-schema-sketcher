import { useMemo, useState } from "react";
import { Wrench, RotateCcw, Download, Play } from "lucide-react";
import { useProjectStore } from "@/store/useProjectStore";
import { Badge, Button, Card, Field, PanelHeader, SectionCard, Select, TextArea, TextInput } from "@/components/ui";
import { downloadTextFile, makeFilename } from "@/lib/export";
import {
  BRINGUP_DISCLAIMER,
  RUN_RESULTS,
  RUN_RESULT_LABEL,
  RUN_RESULT_TONE,
  computeBringupReadiness,
  exportBringupRunReport,
  exportDeviceRegistryCsv,
  exportFailedUnitsReport,
  exportGreenhouseReadyCsv,
  exportPilotReadyCsv,
  exportQaSummaryMarkdown,
  exportSerialLogSummary,
  runsForDevice,
  summarizeQa,
  type RunResult,
} from "@/lib/bringup";
import { DeviceRegistryTable } from "./DeviceRegistryTable";
import { BringupChecklist } from "./BringupChecklist";
import { BringupIssueBoard } from "./BringupIssueBoard";
import { SerialLogImport } from "./SerialLogImport";
import { QaSummaryPanel } from "./QaSummaryPanel";
import { DeviceDetailDrawer } from "./DeviceDetailDrawer";

type Tab = "registry" | "run" | "checklist" | "issues" | "serial" | "qa" | "export";
const TABS: { key: Tab; label: string }[] = [
  { key: "registry", label: "Device Registry" },
  { key: "run", label: "Current Bring-Up Run" },
  { key: "checklist", label: "Checklist" },
  { key: "issues", label: "Issues" },
  { key: "serial", label: "Serial Logs" },
  { key: "qa", label: "QA Summary" },
  { key: "export", label: "Export" },
];

function StatCard({ label, value, tone }: { label: string; value: number | string; tone?: string }) {
  return (
    <Card className="p-3">
      <div className="text-[11px] text-slate-500">{label}</div>
      <div className={`mt-0.5 text-lg font-bold ${tone ?? "text-slate-800"}`}>{value}</div>
    </Card>
  );
}

function CurrentRunPanel() {
  const devices = useProjectStore((s) => s.prototypeDevices);
  const runs = useProjectStore((s) => s.bringupRuns);
  const currentDeviceId = useProjectStore((s) => s.currentBringupDeviceId);
  const currentRunId = useProjectStore((s) => s.currentBringupRunId);
  const setCurrentBringupDevice = useProjectStore((s) => s.setCurrentBringupDevice);
  const setCurrentBringupRun = useProjectStore((s) => s.setCurrentBringupRun);
  const createBringupRun = useProjectStore((s) => s.createBringupRun);
  const updateBringupRun = useProjectStore((s) => s.updateBringupRun);

  const device = devices.find((d) => d.id === currentDeviceId);
  const deviceRuns = device ? runsForDevice(runs, device) : [];
  const run = runs.find((r) => r.id === currentRunId);

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <Field label="Device">
          <Select
            value={currentDeviceId ?? ""}
            onChange={(v) => setCurrentBringupDevice(v || null)}
            options={[{ value: "", label: "— select device —" }, ...devices.map((d) => ({ value: d.id, label: `${d.deviceId} · ${d.humanLabel}` }))]}
          />
        </Field>
        <Field label="Run">
          <div className="flex gap-2">
            <Select
              value={currentRunId ?? ""}
              onChange={(v) => setCurrentBringupRun(v || null)}
              options={[{ value: "", label: deviceRuns.length ? "— select run —" : "no runs yet" }, ...deviceRuns.map((r) => ({ value: r.id, label: `${r.runCode} · ${RUN_RESULT_LABEL[r.overallResult]}` }))]}
            />
            <Button variant="primary" onClick={() => device && createBringupRun(device.id)} disabled={!device}><Play size={13} /> New</Button>
          </div>
        </Field>
      </div>

      {!run ? (
        <p className="rounded-lg border border-greenhouse-100 bg-greenhouse-50 px-3 py-6 text-center text-sm text-slate-500">Select a device and run, or create a new run to begin.</p>
      ) : (
        <Card className="p-3">
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs text-slate-500">{run.runCode}</span>
            <Badge tone={RUN_RESULT_TONE[run.overallResult]}>{RUN_RESULT_LABEL[run.overallResult]}</Badge>
            <span className="text-xs text-slate-400">{run.date}</span>
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <Field label="Tester"><TextInput value={run.tester} onChange={(e) => updateBringupRun(run.id, { tester: e.target.value })} /></Field>
            <Field label="Firmware under test"><TextInput value={run.firmwareVersion} onChange={(e) => updateBringupRun(run.id, { firmwareVersion: e.target.value })} /></Field>
            <Field label="Overall result"><Select value={run.overallResult} onChange={(v) => updateBringupRun(run.id, { overallResult: v as RunResult })} options={RUN_RESULTS.map((r) => ({ value: r, label: RUN_RESULT_LABEL[r] }))} /></Field>
          </div>
          <Field label="Notes"><TextArea rows={2} value={run.notes} onChange={(e) => updateBringupRun(run.id, { notes: e.target.value })} /></Field>
          <p className="mt-1 text-[11px] text-slate-400">Overall result auto-updates from checklist results; you can override it here. Fill the checklist on the Checklist tab.</p>
        </Card>
      )}
    </div>
  );
}

export function BringupPage() {
  const project = useProjectStore((s) => s.project);
  const devices = useProjectStore((s) => s.prototypeDevices);
  const runs = useProjectStore((s) => s.bringupRuns);
  const issues = useProjectStore((s) => s.bringupIssues);
  const checklist = useProjectStore((s) => s.bringupChecklist);
  const currentRunId = useProjectStore((s) => s.currentBringupRunId);
  const resetBringup = useProjectStore((s) => s.resetBringup);

  const [tab, setTab] = useState<Tab>("registry");
  const [openDeviceId, setOpenDeviceId] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState("");

  const readiness = useMemo(() => computeBringupReadiness(devices, runs, issues), [devices, runs, issues]);
  const qa = useMemo(() => summarizeQa(devices, runs, issues), [devices, runs, issues]);
  const currentRun = runs.find((r) => r.id === currentRunId);
  const currentDevice = currentRun ? devices.find((d) => d.id === currentRun.deviceId) : undefined;

  const download = (base: string, ext: string, content: string, mime: string) => {
    downloadTextFile(makeFilename(project, base, ext), content, mime);
    setStatusMsg(`Downloaded ${base}.${ext}`);
  };

  return (
    <div className="space-y-4">
      <PanelHeader
        title="Hardware Bring-Up Console"
        description="Track individual Bloomii prototype boards through bench bring-up: flashing, sensor and Wi-Fi verification, telemetry, enclosure assembly, greenhouse assignment, QA and issue resolution."
        actions={<Button onClick={resetBringup} variant="amber"><RotateCcw size={14} /> Reset</Button>}
      />

      <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
        <Wrench size={14} className="mt-0.5 shrink-0" />
        <span>{BRINGUP_DISCLAIMER}</span>
      </div>

      <div className="grid grid-cols-2 gap-2.5 md:grid-cols-3 xl:grid-cols-6">
        <StatCard label="Active devices" value={readiness.activeDevices} />
        <StatCard label="Greenhouse-ready" value={readiness.greenhouseReady} />
        <StatCard label="Pilot-ready" value={readiness.pilotReady} />
        <StatCard label="Failed / blocked" value={qa.failedDevices.length} tone={qa.failedDevices.length ? "text-amber-600" : undefined} />
        <StatCard label="Critical issues" value={readiness.criticalIssues} tone={readiness.criticalIssues ? "text-red-600" : undefined} />
        <StatCard label="Readiness" value={readiness.score} tone={readiness.criticalIssues ? "text-red-600" : undefined} />
      </div>

      <div className="flex flex-wrap gap-1 border-b border-greenhouse-100">
        {TABS.map((t) => (
          <button key={t.key} onClick={() => setTab(t.key)} className={`border-b-2 px-3 py-2 text-sm font-medium transition-colors ${tab === t.key ? "border-greenhouse-500 text-greenhouse-700" : "border-transparent text-slate-500 hover:text-slate-700"}`}>{t.label}</button>
        ))}
      </div>

      {tab === "registry" && <DeviceRegistryTable onOpenDevice={(id) => setOpenDeviceId(id)} />}
      {tab === "run" && <CurrentRunPanel />}
      {tab === "checklist" && <BringupChecklist />}
      {tab === "issues" && <BringupIssueBoard />}
      {tab === "serial" && <SerialLogImport />}
      {tab === "qa" && <QaSummaryPanel />}

      {tab === "export" && (
        <SectionCard title="Exports" description="Deterministic hardware bring-up artifacts.">
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => download("device_registry", "csv", exportDeviceRegistryCsv(devices), "text/csv")}><Download size={14} /> device_registry.csv</Button>
            <Button onClick={() => currentDevice && currentRun && download(`bringup_run_report_${currentDevice.deviceId}`, "md", exportBringupRunReport(currentDevice, currentRun, checklist), "text/markdown")} disabled={!currentDevice || !currentRun}><Download size={14} /> bringup_run_report.md</Button>
            <Button onClick={() => download("qa_summary", "md", exportQaSummaryMarkdown(devices, runs, issues), "text/markdown")}><Download size={14} /> qa_summary.md</Button>
            <Button onClick={() => download("failed_units_report", "md", exportFailedUnitsReport(devices, runs, issues), "text/markdown")}><Download size={14} /> failed_units_report.md</Button>
            <Button onClick={() => download("serial_log_summary", "md", exportSerialLogSummary(devices, runs), "text/markdown")}><Download size={14} /> serial_log_summary.md</Button>
            <Button onClick={() => download("greenhouse_ready_devices", "csv", exportGreenhouseReadyCsv(devices, runs, issues), "text/csv")}><Download size={14} /> greenhouse_ready_devices.csv</Button>
            <Button onClick={() => download("pilot_ready_devices", "csv", exportPilotReadyCsv(devices, runs, issues), "text/csv")}><Download size={14} /> pilot_ready_devices.csv</Button>
          </div>
          <p className="mt-2 text-[11px] text-slate-400">The run report exports the currently selected run (set it on the Current Bring-Up Run tab).</p>
        </SectionCard>
      )}

      {statusMsg && <p className="text-xs text-greenhouse-700">{statusMsg}</p>}

      {openDeviceId && <DeviceDetailDrawer deviceId={openDeviceId} onClose={() => setOpenDeviceId(null)} />}
    </div>
  );
}
