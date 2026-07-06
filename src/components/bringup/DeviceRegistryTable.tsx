import { useMemo, useState } from "react";
import { Plus, Play, Trash2, Upload, Download } from "lucide-react";
import { useProjectStore } from "@/store/useProjectStore";
import { Badge, Button, TextArea, Th } from "@/components/ui";
import { downloadTextFile, makeFilename } from "@/lib/export";
import {
  DEVICE_STATUSES,
  DEVICE_STATUS_LABEL,
  DEVICE_STATUS_TONE,
  QA_STATUSES,
  QA_STATUS_LABEL,
  QA_STATUS_TONE,
  computeDeviceReadiness,
  exportDeviceRegistryCsv,
  type DeviceStatus,
  type QaStatus,
} from "@/lib/bringup";

export function DeviceRegistryTable({ onOpenDevice }: { onOpenDevice: (id: string) => void }) {
  const project = useProjectStore((s) => s.project);
  const devices = useProjectStore((s) => s.prototypeDevices);
  const runs = useProjectStore((s) => s.bringupRuns);
  const issues = useProjectStore((s) => s.bringupIssues);
  const addDevice = useProjectStore((s) => s.addDevice);
  const updateDevice = useProjectStore((s) => s.updateDevice);
  const removeDevice = useProjectStore((s) => s.removeDevice);
  const createBringupRun = useProjectStore((s) => s.createBringupRun);
  const importDeviceCsv = useProjectStore((s) => s.importDeviceCsv);

  const [statusFilter, setStatusFilter] = useState<DeviceStatus | "all">("all");
  const [qaFilter, setQaFilter] = useState<QaStatus | "all">("all");
  const [showImport, setShowImport] = useState(false);
  const [csvText, setCsvText] = useState("");
  const [msg, setMsg] = useState("");

  const readinessOf = useMemo(() => {
    const map = new Map(devices.map((d) => [d.id, computeDeviceReadiness(d, runs, issues)]));
    return (id: string) => map.get(id)!;
  }, [devices, runs, issues]);

  const filtered = devices.filter((d) => (statusFilter === "all" || d.status === statusFilter) && (qaFilter === "all" || d.qaStatus === qaFilter));

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as DeviceStatus | "all")} className="rounded-lg border border-greenhouse-100 px-2 py-1.5 text-xs">
          <option value="all">All statuses</option>
          {DEVICE_STATUSES.map((s) => <option key={s} value={s}>{DEVICE_STATUS_LABEL[s]}</option>)}
        </select>
        <select value={qaFilter} onChange={(e) => setQaFilter(e.target.value as QaStatus | "all")} className="rounded-lg border border-greenhouse-100 px-2 py-1.5 text-xs">
          <option value="all">All QA</option>
          {QA_STATUSES.map((s) => <option key={s} value={s}>{QA_STATUS_LABEL[s]}</option>)}
        </select>
        <Badge tone="slate">{filtered.length} shown</Badge>
        <div className="ml-auto flex flex-wrap gap-2">
          <Button onClick={addDevice}><Plus size={13} /> Add device</Button>
          <Button onClick={() => setShowImport((v) => !v)}><Upload size={13} /> Import CSV</Button>
          <Button onClick={() => { downloadTextFile(makeFilename(project, "device_registry", "csv"), exportDeviceRegistryCsv(devices), "text/csv"); setMsg("Downloaded device_registry.csv"); }}><Download size={13} /> Export CSV</Button>
        </div>
      </div>

      {showImport && (
        <div className="rounded-lg border border-greenhouse-100 bg-white p-3">
          <p className="mb-1 text-xs text-slate-500">Paste a CSV with at least a "Device ID" column (Label, PCB, Firmware, Enclosure, Soil Probe, Location, Pilot User, Notes optional).</p>
          <TextArea rows={4} value={csvText} onChange={(e) => setCsvText(e.target.value)} placeholder="Device ID,Label&#10;BLOOMII-GH-001,Greenhouse 1" />
          <div className="mt-2"><Button variant="primary" onClick={() => { setMsg(importDeviceCsv(csvText)); setCsvText(""); setShowImport(false); }}>Import</Button></div>
        </div>
      )}
      {msg && <p className="text-xs text-greenhouse-700">{msg}</p>}

      <div className="overflow-x-auto rounded-xl border border-greenhouse-100 bg-white">
        <table className="w-full min-w-[920px] border-collapse text-sm">
          <thead>
            <tr className="border-b border-greenhouse-100">
              <Th>Device ID</Th><Th>Label</Th><Th>HW rev</Th><Th>Firmware</Th><Th>Status</Th><Th>QA</Th><Th>Readiness</Th><Th>Actions</Th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((d) => {
              const r = readinessOf(d.id);
              return (
                <tr key={d.id} className="border-b border-greenhouse-50">
                  <td className="py-2 pl-3 pr-3"><button onClick={() => onOpenDevice(d.id)} className="font-mono text-[11px] text-greenhouse-700 hover:underline">{d.deviceId}</button></td>
                  <td className="py-2 pr-3 text-xs text-slate-600">{d.humanLabel}</td>
                  <td className="whitespace-nowrap py-2 pr-3 font-mono text-[10px] text-slate-400">{d.hardwareRevisionId}</td>
                  <td className="py-2 pr-3 font-mono text-[10px] text-slate-500">{d.firmwareVersion || "—"}</td>
                  <td className="py-2 pr-3">
                    <select value={d.status} onChange={(e) => updateDevice(d.id, { status: e.target.value as DeviceStatus })} className="rounded-lg border border-greenhouse-100 px-1.5 py-1 text-xs">
                      {DEVICE_STATUSES.map((s) => <option key={s} value={s}>{DEVICE_STATUS_LABEL[s]}</option>)}
                    </select>
                    <div className="mt-0.5"><Badge tone={DEVICE_STATUS_TONE[d.status]}>{DEVICE_STATUS_LABEL[d.status]}</Badge></div>
                  </td>
                  <td className="py-2 pr-3">
                    <select value={d.qaStatus} onChange={(e) => updateDevice(d.id, { qaStatus: e.target.value as QaStatus })} className="rounded-lg border border-greenhouse-100 px-1.5 py-1 text-xs">
                      {QA_STATUSES.map((s) => <option key={s} value={s}>{QA_STATUS_LABEL[s]}</option>)}
                    </select>
                    <div className="mt-0.5"><Badge tone={QA_STATUS_TONE[d.qaStatus]}>{QA_STATUS_LABEL[d.qaStatus]}</Badge></div>
                  </td>
                  <td className="py-2 pr-3">
                    <div className="flex flex-col gap-0.5">
                      <Badge tone={r.greenhouseReady ? "green" : "slate"}>GH {r.greenhouseReady ? "✓" : "—"}</Badge>
                      <Badge tone={r.pilotReady ? "green" : "slate"}>Pilot {r.pilotReady ? "✓" : "—"}</Badge>
                    </div>
                  </td>
                  <td className="py-2 pr-3">
                    <div className="flex flex-wrap gap-1">
                      <Button onClick={() => onOpenDevice(d.id)}>Open</Button>
                      <Button onClick={() => createBringupRun(d.id)}><Play size={12} /> Run</Button>
                      <button onClick={() => removeDevice(d.id)} className="text-slate-300 hover:text-red-500"><Trash2 size={14} /></button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
