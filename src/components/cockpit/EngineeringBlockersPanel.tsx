import { OctagonAlert } from "lucide-react";
import { Badge, Card } from "@/components/ui";
import { BLOCKER_SEVERITY_TONE, type EngineeringBlocker } from "@/lib/cockpit";
import type { Section as StoreSection } from "@/store/useProjectStore";

export function EngineeringBlockersPanel({ blockers, onOpen }: { blockers: EngineeringBlocker[]; onOpen: (s: StoreSection) => void }) {
  return (
    <Card className="p-4">
      <h3 className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-slate-700">
        <OctagonAlert size={15} className="text-red-600" /> Engineering blockers
        {blockers.length > 0 && <span className="rounded-full bg-red-100 px-1.5 py-0.5 text-[10px] font-medium text-red-700">{blockers.length}</span>}
      </h3>
      {blockers.length === 0 ? (
        <p className="text-xs text-greenhouse-600">No blocking issues in the current state.</p>
      ) : (
        <ul className="space-y-1.5">
          {blockers.map((b) => (
            <li key={b.id} className="rounded-lg border border-red-100 bg-red-50/60 p-2">
              <div className="flex items-start justify-between gap-2">
                <span className="text-xs font-medium text-slate-800">{b.message}</span>
                <Badge tone={BLOCKER_SEVERITY_TONE[b.severity]}>{b.severity}</Badge>
              </div>
              <div className="mt-0.5 text-[11px] text-slate-500">{b.recommendation}</div>
              <button onClick={() => onOpen(b.section as StoreSection)} className="mt-1 text-[11px] font-medium text-greenhouse-700 hover:underline">Open {b.title} →</button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
