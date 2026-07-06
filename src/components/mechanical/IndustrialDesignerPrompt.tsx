import { useMemo, useState } from "react";
import { Copy, Check, Download } from "lucide-react";
import { useProjectStore } from "@/store/useProjectStore";
import { Button } from "@/components/ui";
import { copyToClipboard, downloadTextFile, makeFilename } from "@/lib/export";
import { exportIndustrialDesignerHandoff } from "@/lib/mechanical";

export function IndustrialDesignerPrompt() {
  const project = useProjectStore((s) => s.project);
  const concept = useProjectStore((s) => s.enclosureConcept);
  const constraints = useProjectStore((s) => s.mechanicalConstraints);
  const [copied, setCopied] = useState(false);

  const doc = useMemo(() => exportIndustrialDesignerHandoff(concept, constraints, project), [concept, constraints, project]);

  const copy = async () => {
    const ok = await copyToClipboard(doc);
    setCopied(ok);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="space-y-3">
      <p className="text-xs text-slate-500">A ready-to-send brief for an industrial / mechanical designer. Generated from the concept + constraints — no CAD, no IP guarantees.</p>
      <div className="flex flex-wrap gap-2">
        <Button onClick={copy}>{copied ? <Check size={14} /> : <Copy size={14} />} Copy</Button>
        <Button variant="primary" onClick={() => downloadTextFile(makeFilename(project, "industrial_designer_handoff", "md"), doc, "text/markdown")}><Download size={14} /> Download handoff</Button>
      </div>
      <pre className="max-h-[460px] overflow-auto rounded-lg border border-greenhouse-100 bg-slate-900 p-3 text-[11px] leading-relaxed text-slate-100">{doc}</pre>
    </div>
  );
}
