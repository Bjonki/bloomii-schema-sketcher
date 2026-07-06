import { CheckSquare, Square } from "lucide-react";
import { useProjectStore } from "@/store/useProjectStore";
import { Card } from "@/components/ui";

/** Required-input + manufacturing-file checklists with toggles. */
export function PilotChecklist() {
  const pack = useProjectStore((s) => s.pilotPack);
  const toggleInput = useProjectStore((s) => s.toggleRequiredInput);
  const toggleFile = useProjectStore((s) => s.toggleManufacturingFile);

  const inputsDone = pack.requiredInputs.filter((r) => r.provided).length;
  const filesDone = pack.manufacturingFiles.filter((m) => m.provided).length;

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <Card className="p-4">
        <div className="mb-2 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-700">Required inputs</h3>
          <span className="text-xs text-slate-400">{inputsDone}/{pack.requiredInputs.length}</span>
        </div>
        <ul className="space-y-1">
          {pack.requiredInputs.map((r) => (
            <li key={r.id}>
              <button onClick={() => toggleInput(r.id)} className="flex w-full items-start gap-2 rounded-lg px-2 py-1.5 text-left hover:bg-greenhouse-50">
                {r.provided ? <CheckSquare size={16} className="mt-0.5 shrink-0 text-greenhouse-600" /> : <Square size={16} className="mt-0.5 shrink-0 text-slate-300" />}
                <span className={`text-sm ${r.provided ? "text-slate-400 line-through" : "text-slate-700"}`}>{r.label}</span>
              </button>
            </li>
          ))}
        </ul>
      </Card>

      <Card className="p-4">
        <div className="mb-2 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-700">Manufacturing files</h3>
          <span className="text-xs text-slate-400">{filesDone}/{pack.manufacturingFiles.length}</span>
        </div>
        <ul className="space-y-1">
          {pack.manufacturingFiles.map((m) => (
            <li key={m.id}>
              <button onClick={() => toggleFile(m.id)} className="flex w-full items-start gap-2 rounded-lg px-2 py-1.5 text-left hover:bg-greenhouse-50">
                {m.provided ? <CheckSquare size={16} className="mt-0.5 shrink-0 text-greenhouse-600" /> : <Square size={16} className="mt-0.5 shrink-0 text-slate-300" />}
                <span className={`text-sm ${m.provided ? "text-slate-400 line-through" : "text-slate-700"}`}>{m.label}</span>
              </button>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
