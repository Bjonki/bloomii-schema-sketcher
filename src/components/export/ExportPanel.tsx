import { useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import {
  FileText,
  Image as ImageIcon,
  GitBranch,
  Table,
  FileJson,
  FileCode,
  MessageSquare,
  Cpu,
  Upload,
  ClipboardCheck,
  AlertOctagon,
  TriangleAlert,
} from "lucide-react";
import { useProjectStore } from "@/store/useProjectStore";
import { summarizeValidation, validateProject } from "@/lib/validation";
import { gatherCopilotFindings } from "@/lib/copilot";
import { EXPORT_DEFS, importProjectJson, type ExportContext } from "@/lib/export";
import { Badge, Button, PanelHeader } from "@/components/ui";
import { ExportButton } from "./ExportButton";
import { ExportPreview } from "./ExportPreview";

const ICONS: Record<string, ReactNode> = {
  markdown: <FileText size={16} />,
  svg: <ImageIcon size={16} />,
  mermaid: <GitBranch size={16} />,
  csv_bom: <Table size={16} />,
  csv_netlist: <Table size={16} />,
  csv_pinmap: <Table size={16} />,
  csv_testpoints: <Table size={16} />,
  json: <FileJson size={16} />,
  skidl: <FileCode size={16} />,
  expert_prompt: <MessageSquare size={16} />,
  pcb_prompt: <Cpu size={16} />,
  component_mapping_csv: <Table size={16} />,
  firmware_bundle: <FileCode size={16} />,
  firmware_readme: <FileText size={16} />,
  firmware_bringup: <ClipboardCheck size={16} />,
  telemetry_contract: <FileText size={16} />,
  telemetry_schema: <FileCode size={16} />,
  telemetry_openapi: <FileCode size={16} />,
  telemetry_sql: <Table size={16} />,
  telemetry_example: <FileJson size={16} />,
  telemetry_ingestion: <FileText size={16} />,
  test_plan: <FileText size={16} />,
  test_cases_csv: <Table size={16} />,
  test_run_sheet: <FileText size={16} />,
  test_pilot_readiness: <ClipboardCheck size={16} />,
  test_field_log: <Table size={16} />,
  test_bench_checklist: <ClipboardCheck size={16} />,
  pilot_pack: <FileText size={16} />,
  pilot_complete: <FileCode size={16} />,
};

export function ExportPanel() {
  const project = useProjectStore((s) => s.project);
  const view = useProjectStore((s) => s.canvasView);
  const importProject = useProjectStore((s) => s.importProject);
  const copilotFindings = useProjectStore((s) => s.copilotFindings);
  const setCopilotFindings = useProjectStore((s) => s.setCopilotFindings);
  const componentLibrary = useProjectStore((s) => s.componentLibrary);
  const componentMappings = useProjectStore((s) => s.componentMappings);
  const pcbConstraints = useProjectStore((s) => s.pcbConstraints);
  const firmwareConfig = useProjectStore((s) => s.firmwareConfig);
  const telemetryContract = useProjectStore((s) => s.telemetryContract);
  const testPlan = useProjectStore((s) => s.testPlan);
  const pilotPack = useProjectStore((s) => s.pilotPack);

  const [selectedId, setSelectedId] = useState("markdown");
  const [status, setStatus] = useState("");
  const [importError, setImportError] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  const counts = useMemo(() => summarizeValidation(validateProject(project)), [project]);
  const ctx: ExportContext = { project, view, copilotFindings, componentLibrary, componentMappings, pcbConstraints, firmwareConfig, telemetryContract, testPlan, pilotPack };
  const selected = EXPORT_DEFS.find((d) => d.id === selectedId) ?? EXPORT_DEFS[0];

  const onImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setImportError("");
    const result = importProjectJson(await file.text());
    if (result.ok && result.project) {
      importProject(result.project); // only replaces once validated
      setStatus(`Imported "${result.project.projectName}".`);
    } else {
      setImportError(result.error ?? "Import failed.");
    }
  };

  return (
    <div>
      <PanelHeader
        title="Export"
        description="Portable artifacts for engineers, PCB/firmware/industrial designers, manufacturing advisors and investors. All generated locally."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="red">{counts.critical} critical</Badge>
            <Badge tone="orange">{counts.error} error</Badge>
            <Badge tone="amber">{counts.warning} warning</Badge>
            <Button
              onClick={() => {
                setCopilotFindings(gatherCopilotFindings(project, validateProject(project)));
                setStatus("Copilot findings added to the review pack.");
              }}
            >
              <ClipboardCheck size={14} /> Add Copilot findings
            </Button>
          </div>
        }
      />

      {counts.critical > 0 && (
        <div className="mb-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          <AlertOctagon size={15} className="mt-0.5 shrink-0" />
          <span>
            <strong>Export allowed, but this design has {counts.critical} critical issue(s).</strong> It should not be sent as
            ready for manufacture. Resolve critical findings in the Validation panel first.
          </span>
        </div>
      )}
      <div className="mb-4 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
        <TriangleAlert size={15} className="mt-0.5 shrink-0" />
        <span>Architecture sketch / expert-review draft. Not manufacturing-ready. Requires qualified electronics review before PCB manufacture.</span>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,420px)_minmax(0,1fr)]">
        <div className="space-y-3">
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-1">
            {EXPORT_DEFS.map((def) => (
              <ExportButton
                key={def.id}
                def={def}
                ctx={ctx}
                icon={ICONS[def.id]}
                selected={selectedId === def.id}
                onSelect={() => setSelectedId(def.id)}
                onDownloaded={(f) => setStatus(`Downloaded ${f}.`)}
              />
            ))}
          </div>

          <div className="rounded-xl border border-greenhouse-100 bg-white p-3 shadow-card">
            <h3 className="mb-2 text-sm font-semibold text-slate-700">Import project JSON</h3>
            <Button onClick={() => fileRef.current?.click()}>
              <Upload size={14} /> Choose file…
            </Button>
            <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={onImport} />
            <p className="mt-2 text-[11px] text-slate-400">Your current project is only replaced once the file passes schema validation.</p>
            {importError && <p className="mt-1 text-xs text-red-600">Import failed: {importError}</p>}
          </div>

          {status && <p className="text-xs text-greenhouse-600">{status}</p>}
        </div>

        <div className="min-h-[70vh]">
          <ExportPreview def={selected} ctx={ctx} />
        </div>
      </div>
    </div>
  );
}
