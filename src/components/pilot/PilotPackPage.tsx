import { useMemo, useState } from "react";
import { Download, RotateCcw, TriangleAlert, AlertOctagon, Package } from "lucide-react";
import { useProjectStore } from "@/store/useProjectStore";
import {
  BATCH_DEFAULT_SIZE,
  BATCH_PURPOSE_LABEL,
  PILOT_DISCLAIMER,
  DO_NOT_MANUFACTURE_UNTIL,
  blockingGates,
  bomReadinessWarnings,
  computePilotReadiness,
  evaluateRiskGates,
  exportCompletePilotPackBundle,
  exportDeviceRegistryCsv,
  exportPilotManufacturingPackMarkdown,
  exportPilotRiskGates,
  type BatchPurpose,
  type PilotDeps,
} from "@/lib/pilot";
import { downloadTextFile, makeFilename } from "@/lib/export";
import { Badge, Button, Card, PanelHeader, Select, TextInput } from "@/components/ui";
import { PilotReadinessScore } from "./PilotReadinessScore";
import { PilotChecklist } from "./PilotChecklist";
import { PilotRiskGate } from "./PilotRiskGate";
import { AssemblyPackPreview } from "./AssemblyPackPreview";

type Tab = "overview" | "gates" | "inputs" | "documents";

const PURPOSE_OPTIONS = (Object.keys(BATCH_PURPOSE_LABEL) as BatchPurpose[]).map((v) => ({ value: v, label: BATCH_PURPOSE_LABEL[v] }));

export function PilotPackPage() {
  const project = useProjectStore((s) => s.project);
  const pack = useProjectStore((s) => s.pilotPack);
  const componentLibrary = useProjectStore((s) => s.componentLibrary);
  const componentMappings = useProjectStore((s) => s.componentMappings);
  const pcbConstraints = useProjectStore((s) => s.pcbConstraints);
  const firmwareConfig = useProjectStore((s) => s.firmwareConfig);
  const telemetryContract = useProjectStore((s) => s.telemetryContract);
  const testPlan = useProjectStore((s) => s.testPlan);
  const updatePilotPack = useProjectStore((s) => s.updatePilotPack);
  const reset = useProjectStore((s) => s.resetPilotPack);

  const [tab, setTab] = useState<Tab>("overview");
  const [status, setStatus] = useState("");

  const deps: PilotDeps = useMemo(
    () => ({ project, componentLibrary, componentMappings, pcbConstraints, firmwareConfig, telemetryContract, testPlan }),
    [project, componentLibrary, componentMappings, pcbConstraints, firmwareConfig, telemetryContract, testPlan],
  );

  const readiness = useMemo(() => computePilotReadiness(deps, pack), [deps, pack]);
  const gates = useMemo(() => evaluateRiskGates(deps, pack.riskGates), [deps, pack.riskGates]);
  const blocking = useMemo(() => blockingGates(gates), [gates]);
  const bomWarnings = useMemo(() => bomReadinessWarnings(deps), [deps]);

  const download = (kind: string) => {
    let content = "", file = "", mime = "text/markdown";
    switch (kind) {
      case "pack": content = exportPilotManufacturingPackMarkdown(pack, deps); file = makeFilename(project, "pilot_manufacturing_pack", "md"); break;
      case "bundle": content = exportCompletePilotPackBundle(pack, deps); file = makeFilename(project, "complete_pilot_pack", "txt"); mime = "text/plain"; break;
      case "gates": content = exportPilotRiskGates(pack, deps); file = makeFilename(project, "pilot_risk_gates", "md"); break;
      case "registry": content = exportDeviceRegistryCsv(pack); file = makeFilename(project, "device_registry_template", "csv"); mime = "text/csv"; break;
    }
    downloadTextFile(file, content, mime);
    setStatus(`Downloaded ${file}.`);
  };

  const setPurpose = (p: BatchPurpose) => updatePilotPack({ batchPurpose: p, intendedBatchSize: BATCH_DEFAULT_SIZE[p] });

  const tabs: { id: Tab; label: string }[] = [
    { id: "overview", label: "Overview" },
    { id: "gates", label: "Risk Gates" },
    { id: "inputs", label: "Inputs & BOM" },
    { id: "documents", label: "Documents" },
  ];

  return (
    <div>
      <PanelHeader
        title="Pilot Pack"
        description="Generate a controlled pilot manufacturing + assembly pack (5 bench boards → 5–10 greenhouse units → 10–20 pilot units)."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="green">{readiness.total}% ready</Badge>
            <Badge tone="red">{blocking.length} stop</Badge>
            <Button onClick={reset} title="Restore default pilot pack"><RotateCcw size={13} /> Reset</Button>
          </div>
        }
      />

      <div className="mb-4 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
        <TriangleAlert size={15} className="mt-0.5 shrink-0" />
        <span>{PILOT_DISCLAIMER}</span>
      </div>

      {blocking.length > 0 && (
        <div className="mb-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          <AlertOctagon size={15} className="mt-0.5 shrink-0" />
          <span>
            <strong>{blocking.length} STOP gate(s) active — do not manufacture a pilot batch yet:</strong> {blocking.map((g) => g.title).join("; ")}.
          </span>
        </div>
      )}

      <div className="mb-4 flex flex-wrap items-end gap-3">
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-600">Batch purpose</span>
          <div className="w-64"><Select value={pack.batchPurpose} onChange={(v) => setPurpose(v as BatchPurpose)} options={PURPOSE_OPTIONS} /></div>
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-600">Intended batch size</span>
          <div className="w-32"><TextInput type="number" value={pack.intendedBatchSize} onChange={(e) => updatePilotPack({ intendedBatchSize: Number(e.target.value) || 0 })} /></div>
        </label>
        <div className="flex flex-wrap items-center gap-2">
          <Button onClick={() => download("pack")} variant="primary"><Download size={13} /> Pack .md</Button>
          <Button onClick={() => download("bundle")}><Package size={13} /> Complete pack</Button>
          <Button onClick={() => download("gates")}><Download size={13} /> Risk gates</Button>
          <Button onClick={() => download("registry")}><Download size={13} /> Registry CSV</Button>
        </div>
      </div>

      {status && <p className="mb-3 text-xs text-greenhouse-600">{status}</p>}

      <div className="mb-4 flex gap-1 border-b border-greenhouse-100">
        {tabs.map((t) => (
          <button key={t.id} onClick={() => setTab(t.id)} className={`-mb-px border-b-2 px-3 py-2 text-sm font-medium transition-colors ${tab === t.id ? "border-greenhouse-600 text-greenhouse-800" : "border-transparent text-slate-500 hover:text-slate-700"}`}>
            {t.label}
          </button>
        ))}
      </div>

      {tab === "overview" && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <PilotReadinessScore readiness={readiness} />
          <Card className="p-4">
            <h3 className="mb-2 text-sm font-semibold text-slate-700">Do not manufacture a pilot quantity until</h3>
            <ul className="list-disc space-y-0.5 pl-5 text-xs text-slate-600">
              {DO_NOT_MANUFACTURE_UNTIL.map((d, i) => <li key={i}>{d}</li>)}
            </ul>
            <h3 className="mb-2 mt-4 text-sm font-semibold text-slate-700">Spare parts plan (~10–15 active users)</h3>
            <ul className="list-disc space-y-0.5 pl-5 text-xs text-slate-600">
              {pack.sparePartsPlan.map((s, i) => <li key={i}><strong>{s.item}:</strong> {s.recommendation}</li>)}
            </ul>
          </Card>
          <Card className="p-4 lg:col-span-2">
            <h3 className="mb-2 text-sm font-semibold text-slate-700">Packaging contents</h3>
            <ul className="grid grid-cols-1 gap-0.5 pl-5 text-xs text-slate-600 sm:grid-cols-2 list-disc">
              {pack.packagingContents.map((p, i) => <li key={i}>{p}</li>)}
            </ul>
          </Card>
        </div>
      )}

      {tab === "gates" && <PilotRiskGate gates={gates} />}

      {tab === "inputs" && (
        <div className="space-y-4">
          <PilotChecklist />
          <Card className="p-4">
            <h3 className="mb-2 text-sm font-semibold text-slate-700">BOM readiness</h3>
            {bomWarnings.length === 0 ? (
              <p className="text-xs text-greenhouse-600">BOM looks ready for a pilot.</p>
            ) : (
              <ul className="list-disc space-y-0.5 pl-5 text-xs text-amber-700">
                {bomWarnings.map((w, i) => <li key={i}>{w}</li>)}
              </ul>
            )}
          </Card>
        </div>
      )}

      {tab === "documents" && <AssemblyPackPreview deps={deps} />}
    </div>
  );
}
