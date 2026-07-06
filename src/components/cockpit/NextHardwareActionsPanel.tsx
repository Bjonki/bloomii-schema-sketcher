import { ListChecks } from "lucide-react";
import { Badge, Card } from "@/components/ui";
import {
  PRIORITY_TONE,
  STAGE_LABEL,
  type NextHardwareAction,
} from "@/lib/cockpit";
import type { Section as StoreSection } from "@/store/useProjectStore";

export function NextHardwareActionsPanel({ actions, onOpen }: { actions: NextHardwareAction[]; onOpen: (s: StoreSection) => void }) {
  return (
    <Card className="p-4">
      <h3 className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-slate-700">
        <ListChecks size={15} className="text-greenhouse-600" /> Next hardware actions
      </h3>
      {actions.length === 0 ? (
        <p className="text-xs text-slate-400">No actions — everything looks addressed.</p>
      ) : (
        <ol className="space-y-2">
          {actions.map((a) => (
            <li key={a.id} className="rounded-lg border border-greenhouse-100 bg-white p-2.5">
              <div className="flex items-start justify-between gap-2">
                <span className="text-sm font-medium text-slate-800">{a.title}</span>
                <div className="flex shrink-0 gap-1">
                  <Badge tone={PRIORITY_TONE[a.priority]}>{a.priority}</Badge>
                  <Badge tone="blue">{STAGE_LABEL[a.estimatedStage]}</Badge>
                </div>
              </div>
              <div className="mt-0.5 text-[11px] text-slate-500">{a.whyItMatters}</div>
              <div className="mt-1 flex items-center justify-between gap-2">
                <span className="font-mono text-[10px] text-slate-400">→ {a.suggestedOutput}</span>
                <button onClick={() => onOpen(a.section as StoreSection)} className="text-[11px] font-medium text-greenhouse-700 hover:underline">Open section →</button>
              </div>
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}
