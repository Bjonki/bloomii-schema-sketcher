import { useMemo, useState } from "react";
import { Copy, Check, Download } from "lucide-react";
import { useProjectStore } from "@/store/useProjectStore";
import {
  exportAssemblyInstructions,
  exportDeviceRegistryCsv,
  exportFlashingInstructions,
  exportPackagingContents,
  exportPilotBomCsv,
  exportPilotSupportScript,
  exportQaChecklist,
  type PilotDeps,
} from "@/lib/pilot";
import { copyToClipboard, downloadTextFile, makeFilename } from "@/lib/export";
import { Card, Select } from "@/components/ui";

const DOCS = [
  { id: "assembly", label: "Assembly instructions", ext: "md", mime: "text/markdown", base: "assembly_instructions" },
  { id: "flashing", label: "Flashing instructions", ext: "md", mime: "text/markdown", base: "flashing_instructions" },
  { id: "qa", label: "QA checklist", ext: "md", mime: "text/markdown", base: "qa_checklist" },
  { id: "bom", label: "Pilot BOM (CSV)", ext: "csv", mime: "text/csv", base: "pilot_bom_template" },
  { id: "registry", label: "Device registry (CSV)", ext: "csv", mime: "text/csv", base: "device_registry_template" },
  { id: "packaging", label: "Packaging contents", ext: "md", mime: "text/markdown", base: "packaging_contents" },
  { id: "support", label: "Support script", ext: "md", mime: "text/markdown", base: "pilot_support_script" },
];

/** Preview + copy/download the generated pilot pack documents. */
export function AssemblyPackPreview({ deps }: { deps: PilotDeps }) {
  const project = useProjectStore((s) => s.project);
  const pack = useProjectStore((s) => s.pilotPack);
  const [docId, setDocId] = useState("assembly");
  const [copied, setCopied] = useState(false);

  const doc = DOCS.find((d) => d.id === docId) ?? DOCS[0];
  const content = useMemo(() => {
    switch (doc.id) {
      case "assembly": return exportAssemblyInstructions(pack, deps);
      case "flashing": return exportFlashingInstructions(pack, deps);
      case "qa": return exportQaChecklist(pack);
      case "bom": return exportPilotBomCsv(pack, deps);
      case "registry": return exportDeviceRegistryCsv(pack);
      case "packaging": return exportPackagingContents(pack);
      case "support": return exportPilotSupportScript(pack);
      default: return "";
    }
  }, [doc.id, pack, deps]);

  const filename = makeFilename(project, doc.base, doc.ext);

  return (
    <Card className="flex flex-col overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-greenhouse-100 px-3 py-2">
        <div className="w-56">
          <Select value={docId} onChange={setDocId} options={DOCS.map((d) => ({ value: d.id, label: d.label }))} />
        </div>
        <div className="flex items-center gap-1.5">
          <button
            onClick={async () => {
              if (await copyToClipboard(content)) {
                setCopied(true);
                setTimeout(() => setCopied(false), 1500);
              }
            }}
            className="inline-flex items-center gap-1 rounded-md border border-greenhouse-100 bg-white px-2 py-1 text-xs font-medium text-greenhouse-700 hover:bg-greenhouse-50"
          >
            {copied ? <Check size={12} /> : <Copy size={12} />} {copied ? "Copied" : "Copy"}
          </button>
          <button onClick={() => downloadTextFile(filename, content, doc.mime)} className="inline-flex items-center gap-1 rounded-md bg-greenhouse-600 px-2 py-1 text-xs font-medium text-white hover:bg-greenhouse-700">
            <Download size={12} /> Download
          </button>
        </div>
      </div>
      <pre className="max-h-[60vh] overflow-auto bg-slate-900 p-3 text-[11px] leading-relaxed text-slate-100">
        <code>{content}</code>
      </pre>
    </Card>
  );
}
