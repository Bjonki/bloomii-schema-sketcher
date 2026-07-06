import { X, Check, Play, Download } from "lucide-react";
import { useProjectStore } from "@/store/useProjectStore";
import { Badge, Button, Field, Select, TextArea, TextInput } from "@/components/ui";
import { downloadTextFile, makeFilename } from "@/lib/export";
import {
  DEVICE_STATUSES,
  DEVICE_STATUS_LABEL,
  ISSUE_SEVERITY_TONE,
  ISSUE_STATUS_LABEL,
  QA_STATUSES,
  QA_STATUS_LABEL,
  computeDeviceReadiness,
  exportBringupRunReport,
  issuesForDevice,
  runsForDevice,
  type DeviceStatus,
  type PrototypeDevice,
  type QaStatus,
  type ReadinessCheck,
} from "@/lib/bringup";

function CheckRow({ c }: { c: ReadinessCheck }) {
  return (
    <li className="flex items-center gap-2 text-xs">
      <span className={c.passed ? "text-greenhouse-600" : "text-slate-300"}>{c.passed ? <Check size={13} /> : <X size={13} />}</span>
      <span className={c.passed ? "text-slate-700" : "text-slate-500"}>{c.label}</span>
    </li>
  );
}

export function DeviceDetailDrawer({ deviceId, onClose }: { deviceId: string; onClose: () => void }) {
  const project = useProjectStore((s) => s.project);
  const device = useProjectStore((s) => s.prototypeDevices.find((d) => d.id === deviceId));
  const runs = useProjectStore((s) => s.bringupRuns);
  const issues = useProjectStore((s) => s.bringupIssues);
  const checklist = useProjectStore((s) => s.bringupChecklist);
  const updateDevice = useProjectStore((s) => s.updateDevice);
  const createBringupRun = useProjectStore((s) => s.createBringupRun);

  if (!device) return null;
  const set = (patch: Partial<PrototypeDevice>) => updateDevice(device.id, patch);
  const readiness = computeDeviceReadiness(device, runs, issues);
  const devRuns = runsForDevice(runs, device);
  const devIssues = issuesForDevice(issues, device.id);

  return (
    <div className="fixed inset-0 z-40 flex justify-end">
      <div className="absolute inset-0 bg-slate-900/30" onClick={onClose} />
      <aside className="relative z-10 flex h-full w-full max-w-xl flex-col overflow-y-auto border-l border-greenhouse-100 bg-white shadow-xl">
        <div className="sticky top-0 flex items-start justify-between gap-3 border-b border-greenhouse-100 bg-white px-5 py-4">
          <div>
            <div className="font-mono text-[11px] text-slate-400">{device.deviceId}</div>
            <h2 className="text-base font-bold text-greenhouse-800">{device.humanLabel}</h2>
            <div className="mt-1 flex flex-wrap gap-1.5">
              <Badge tone={readiness.greenhouseReady ? "green" : "slate"}>Greenhouse {readiness.greenhouseReady ? "ready" : "not ready"}</Badge>
              <Badge tone={readiness.pilotReady ? "green" : "slate"}>Pilot {readiness.pilotReady ? "ready" : "not ready"}</Badge>
            </div>
          </div>
          <button onClick={onClose} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"><X size={18} /></button>
        </div>

        <div className="space-y-4 px-5 py-4 text-sm">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Device ID"><TextInput value={device.deviceId} onChange={(e) => set({ deviceId: e.target.value })} /></Field>
            <Field label="Label"><TextInput value={device.humanLabel} onChange={(e) => set({ humanLabel: e.target.value })} /></Field>
            <Field label="Firmware version"><TextInput value={device.firmwareVersion} onChange={(e) => set({ firmwareVersion: e.target.value })} /></Field>
            <Field label="PCB revision"><TextInput value={device.pcbRevision} onChange={(e) => set({ pcbRevision: e.target.value })} /></Field>
            <Field label="Enclosure revision"><TextInput value={device.enclosureRevision} onChange={(e) => set({ enclosureRevision: e.target.value })} /></Field>
            <Field label="Soil probe id"><TextInput value={device.soilProbeId} onChange={(e) => set({ soilProbeId: e.target.value })} /></Field>
            <Field label="Assigned location"><TextInput value={device.assignedLocation} onChange={(e) => set({ assignedLocation: e.target.value })} /></Field>
            <Field label="Pilot user code"><TextInput value={device.assignedPilotUserCode} onChange={(e) => set({ assignedPilotUserCode: e.target.value })} /></Field>
            <Field label="Status"><Select value={device.status} onChange={(v) => set({ status: v as DeviceStatus })} options={DEVICE_STATUSES.map((s) => ({ value: s, label: DEVICE_STATUS_LABEL[s] }))} /></Field>
            <Field label="QA status"><Select value={device.qaStatus} onChange={(v) => set({ qaStatus: v as QaStatus })} options={QA_STATUSES.map((s) => ({ value: s, label: QA_STATUS_LABEL[s] }))} /></Field>
          </div>
          <Field label="Notes"><TextArea rows={2} value={device.notes} onChange={(e) => set({ notes: e.target.value })} /></Field>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <section>
              <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Greenhouse readiness</h3>
              <ul className="space-y-0.5">{readiness.greenhouseChecks.map((c, i) => <CheckRow key={i} c={c} />)}</ul>
            </section>
            <section>
              <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Pilot readiness</h3>
              <ul className="space-y-0.5">{readiness.pilotChecks.map((c, i) => <CheckRow key={i} c={c} />)}</ul>
            </section>
          </div>

          <section>
            <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Issues ({devIssues.length})</h3>
            {devIssues.length === 0 ? <p className="text-xs text-slate-400">No issues.</p> : (
              <ul className="space-y-1">
                {devIssues.map((i) => (
                  <li key={i.id} className="flex items-center gap-2 text-xs">
                    <Badge tone={ISSUE_SEVERITY_TONE[i.severity]}>{i.severity}</Badge>
                    <span className="text-slate-700">{i.issueCode} {i.title}</span>
                    <span className="text-slate-400">({ISSUE_STATUS_LABEL[i.status]})</span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section>
            <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Runs ({devRuns.length})</h3>
            <div className="flex flex-wrap gap-2">
              <Button variant="primary" onClick={() => createBringupRun(device.id)}><Play size={13} /> New run</Button>
              {devRuns[0] && (
                <Button onClick={() => downloadTextFile(makeFilename(project, `bringup_run_report_${device.deviceId}`, "md"), exportBringupRunReport(device, devRuns[0], checklist), "text/markdown")}><Download size={13} /> Run report</Button>
              )}
            </div>
          </section>
        </div>
      </aside>
    </div>
  );
}
