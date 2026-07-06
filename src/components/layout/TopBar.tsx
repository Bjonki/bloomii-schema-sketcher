import { useMemo } from "react";
import { AlertOctagon, AlertTriangle, Download, RotateCcw, Info, Sparkles } from "lucide-react";
import { useProjectStore } from "@/store/useProjectStore";
import { summarizeValidation, validateProject } from "@/lib/validation";
import { Button } from "@/components/ui";
import { IntelligenceStatusBar } from "@/components/intelligence/IntelligenceStatusBar";

export function TopBar() {
  const project = useProjectStore((s) => s.project);
  const resetDefault = useProjectStore((s) => s.resetDefault);
  const setSection = useProjectStore((s) => s.setSection);

  const counts = useMemo(() => summarizeValidation(validateProject(project)), [project]);

  return (
    <header className="sticky top-0 z-20 flex flex-wrap items-center gap-3 border-b border-greenhouse-100 bg-white/90 px-4 py-2.5 backdrop-blur">
      <div className="flex items-center gap-2">
        <span className="text-sm font-bold text-greenhouse-800">Bloomii Schematic Sketcher</span>
        <span className="hidden text-slate-300 sm:inline">/</span>
        <span className="hidden text-sm text-slate-600 sm:inline">{project.projectName}</span>
        <span className="rounded-md bg-greenhouse-50 px-1.5 py-0.5 text-[11px] font-medium text-greenhouse-700">{project.revision}</span>
      </div>

      <div className="ml-auto flex items-center gap-2">
        <IntelligenceStatusBar />
        <div className="flex items-center gap-1.5">
          <span className="inline-flex items-center gap-1 rounded-md bg-red-100 px-1.5 py-0.5 text-xs font-semibold text-red-700" title="critical">
            <AlertOctagon size={13} /> {counts.critical}
          </span>
          <span className="inline-flex items-center gap-1 rounded-md bg-orange-50 px-1.5 py-0.5 text-xs font-semibold text-orange-600" title="error">
            <AlertOctagon size={13} /> {counts.error}
          </span>
          <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-1.5 py-0.5 text-xs font-semibold text-amber-600" title="warning">
            <AlertTriangle size={13} /> {counts.warning}
          </span>
          <span className="inline-flex items-center gap-1 rounded-md bg-sky-50 px-1.5 py-0.5 text-xs font-semibold text-sky-600" title="info">
            <Info size={13} /> {counts.info}
          </span>
        </div>
        <Button variant="primary" onClick={() => setSection("copilot")}>
          <Sparkles size={14} /> Ask Hardware Copilot
        </Button>
        <Button variant="ghost" onClick={() => setSection("export")}>
          <Download size={14} /> Export
        </Button>
        <Button
          variant="amber"
          onClick={() => {
            if (confirm("Reset to the default Bloomii MVP project? Unsaved edits will be lost.")) resetDefault();
          }}
        >
          <RotateCcw size={14} /> Reset default
        </Button>
      </div>
    </header>
  );
}
