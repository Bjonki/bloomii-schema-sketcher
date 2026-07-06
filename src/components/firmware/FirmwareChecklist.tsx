import { useState } from "react";
import { CheckSquare, Square } from "lucide-react";
import { BRINGUP_STEPS } from "@/lib/firmware";
import { Card } from "@/components/ui";

/** The 17-step bring-up checklist (local check state, not persisted). */
export function FirmwareChecklist({ embedded = false }: { embedded?: boolean }) {
  const [done, setDone] = useState<Set<number>>(new Set());
  const toggle = (i: number) => {
    const next = new Set(done);
    next.has(i) ? next.delete(i) : next.add(i);
    setDone(next);
  };

  const body = (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-sm font-semibold text-slate-700">Bring-up checklist</h3>
        <span className="text-xs text-slate-400">
          {done.size}/{BRINGUP_STEPS.length}
        </span>
      </div>
      <ol className="space-y-1">
        {BRINGUP_STEPS.map((step, i) => {
          const checked = done.has(i);
          return (
            <li key={i}>
              <button onClick={() => toggle(i)} className="flex w-full items-start gap-2 rounded-lg px-2 py-1.5 text-left hover:bg-greenhouse-50">
                {checked ? <CheckSquare size={16} className="mt-0.5 shrink-0 text-greenhouse-600" /> : <Square size={16} className="mt-0.5 shrink-0 text-slate-300" />}
                <span className={`text-sm ${checked ? "text-slate-400 line-through" : "text-slate-700"}`}>
                  <span className="mr-1 font-mono text-[11px] text-slate-400">{i + 1}.</span>
                  {step}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );

  if (embedded) return body;
  return <Card className="p-4">{body}</Card>;
}
