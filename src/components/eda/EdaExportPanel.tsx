import { useMemo, useState } from "react";
import {
  FileCode,
  Package,
  FileText,
  Table,
  ListChecks,
  MessageSquare,
  FlaskConical,
  Download,
  Copy,
  Check,
  TriangleAlert,
  AlertOctagon,
  type LucideIcon,
} from "lucide-react";
import { useProjectStore } from "@/store/useProjectStore";
import { summarizeValidation, validateProject } from "@/lib/validation";
import { copyToClipboard, downloadTextFile } from "@/lib/export";
import {
  EDA_EXPORT_DEFS,
  computeEdaReadiness,
  runEdaValidation,
  type EdaExportContext,
  type EdaExportDef,
} from "@/lib/eda";
import { Badge, PanelHeader, SeverityDot } from "@/components/ui";
import { ComponentMappingPanel } from "./ComponentMappingPanel";
import { EdaReadinessPanel } from "./EdaReadinessPanel";

const ICONS: Record<string, LucideIcon> = {
  skidl_draft: FileCode,
  kicad_scaffold: Package,
  kicad_handoff_readme: FileText,
  netlist_csv: Table,
  component_mapping_report: ListChecks,
  kicad_handoff_prompt: MessageSquare,
  kicad_experimental_schematic: FlaskConical,
};

function ExportCard({ def, ctx, onStatus }: { def: EdaExportDef; ctx: EdaExportContext; onStatus: (s: string) => void }) {
  const [copied, setCopied] = useState(false);
  const Icon = ICONS[def.id] ?? FileText;

  const download = () => {
    const filename = def.filename(ctx);
    downloadTextFile(filename, def.build(ctx), def.mimeType);
    onStatus(`Downloaded ${filename}.`);
  };
  const copy = async () => {
    const ok = await copyToClipboard(def.build(ctx));
    setCopied(ok);
    onStatus(ok ? `Copied ${def.label}.` : "Copy failed.");
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="rounded-xl border border-greenhouse-100 bg-white p-3 shadow-card">
      <div className="flex items-start gap-2.5">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-greenhouse-50 text-greenhouse-600">
          <Icon size={16} />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-semibold text-slate-700">{def.label}</h3>
          <p className="mt-0.5 text-[11px] leading-relaxed text-slate-400">{def.description}</p>
          <p className="mt-1 truncate font-mono text-[10px] text-slate-400">{def.filename(ctx)}</p>
          <div className="mt-2 flex items-center gap-1.5">
            <button
              onClick={download}
              className="inline-flex items-center gap-1 rounded-md bg-greenhouse-600 px-2 py-1 text-xs font-medium text-white hover:bg-greenhouse-700"
            >
              <Download size={12} /> Download
            </button>
            {def.copyable && (
              <button
                onClick={copy}
                className="inline-flex items-center gap-1 rounded-md border border-greenhouse-100 bg-white px-2 py-1 text-xs font-medium text-greenhouse-700 hover:bg-greenhouse-50"
              >
                {copied ? <Check size={12} /> : <Copy size={12} />} {copied ? "Copied" : "Copy"}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

type Tab = "export" | "mapping" | "readiness";

/** EDA Export — SKiDL / KiCad handoff layer. Honest, engineering-safe exports. */
export function EdaExportPanel() {
  const project = useProjectStore((s) => s.project);
  const mappings = useProjectStore((s) => s.edaMappings);
  const [tab, setTab] = useState<Tab>("export");
  const [status, setStatus] = useState("");

  const ctx: EdaExportContext = { project, mappings };
  const readiness = useMemo(() => computeEdaReadiness(project, mappings), [project, mappings]);
  const electrical = useMemo(() => summarizeValidation(validateProject(project)), [project]);
  const edaIssues = useMemo(() => runEdaValidation(project, mappings), [project, mappings]);

  const tabs: { id: Tab; label: string }[] = [
    { id: "export", label: "Exports" },
    { id: "mapping", label: "Component Mapping" },
    { id: "readiness", label: "Readiness" },
  ];

  return (
    <div>
      <PanelHeader
        title="EDA Export"
        description="Robust intermediate exports for a KiCad/SKiDL handoff. Honest by design — nothing here is electrically validated or manufacturing-ready."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="green">{readiness.mappingCompleteness}% mapped</Badge>
            <Badge tone="red">{electrical.critical} critical</Badge>
          </div>
        }
      />

      <div className="mb-4 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
        <TriangleAlert size={15} className="mt-0.5 shrink-0" />
        <span>
          <strong>KiCad/SKiDL handoff draft — not manufacturing-ready and not electrically validated.</strong> Symbols, footprints and
          connections are candidate placeholders. A qualified electronics engineer must create and verify the final KiCad schematic
          (and run ERC) before any PCB is manufactured.
        </span>
      </div>

      {electrical.critical > 0 && (
        <div className="mb-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          <AlertOctagon size={15} className="mt-0.5 shrink-0" />
          <span>
            <strong>Export allowed, but this design has {electrical.critical} critical electrical issue(s).</strong> Resolve them in the
            Validation panel before treating any EDA output as trustworthy.
          </span>
        </div>
      )}

      <div className="mb-4 flex gap-1 border-b border-greenhouse-100">
        {tabs.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`-mb-px border-b-2 px-3 py-2 text-sm font-medium transition-colors ${
              tab === t.id ? "border-greenhouse-600 text-greenhouse-800" : "border-transparent text-slate-500 hover:text-slate-700"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "export" && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
            {EDA_EXPORT_DEFS.map((def) => (
              <ExportCard key={def.id} def={def} ctx={ctx} onStatus={setStatus} />
            ))}
          </div>
          {status && <p className="text-xs text-greenhouse-600">{status}</p>}

          {edaIssues.length > 0 && (
            <div className="rounded-xl border border-greenhouse-100 bg-white p-4 shadow-card">
              <h3 className="mb-2 text-sm font-semibold text-slate-700">EDA export checks ({edaIssues.length})</h3>
              <ul className="space-y-1.5">
                {edaIssues.map((r) => (
                  <li key={`${r.id}-${r.relatedBlockIds.join("_")}`} className="flex items-start gap-2 text-xs text-slate-600">
                    <span className="mt-1">
                      <SeverityDot severity={r.severity} />
                    </span>
                    <span>
                      <strong className="text-slate-700">{r.title}.</strong> {r.message} <span className="text-slate-400">{r.recommendation}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {tab === "mapping" && <ComponentMappingPanel embedded />}
      {tab === "readiness" && <EdaReadinessPanel embedded />}
    </div>
  );
}
