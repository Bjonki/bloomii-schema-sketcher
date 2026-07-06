import { Badge, Button, Select } from "@/components/ui";
import {
  CRITICALITY_TONE,
  FMEA_DUE_STAGE_LABEL,
  MITIGATION_STATUSES,
  MITIGATION_STATUS_LABEL,
  recommendedActions,
  rpnCellClass,
  sortByRpn,
  unmitigatedHighCritical,
  type FmeaItem,
  type MitigationStatus,
} from "@/lib/fmea";

export function FmeaMitigationPlanner({
  items,
  onSelect,
  onSetStatus,
}: {
  items: FmeaItem[];
  onSelect: (id: string) => void;
  onSetStatus: (id: string, status: MitigationStatus) => void;
}) {
  const open = sortByRpn(unmitigatedHighCritical(items));
  const actions = recommendedActions(items);

  return (
    <div className="space-y-4">
      <div>
        <h4 className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">Recommended next actions</h4>
        {actions.length === 0 ? (
          <p className="text-xs text-greenhouse-600">No outstanding FMEA actions.</p>
        ) : (
          <ul className="space-y-1">
            {actions.map((a) => (
              <li key={a.id} className="flex items-start gap-2 text-xs">
                <Badge tone={a.priority === "high" ? "red" : a.priority === "medium" ? "amber" : "slate"}>{a.priority}</Badge>
                <span className="text-slate-700">{a.text}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div>
        <h4 className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">Priority mitigations ({open.length} unmitigated high/critical)</h4>
        {open.length === 0 ? (
          <p className="text-xs text-greenhouse-600">No unmitigated high/critical items.</p>
        ) : (
          <ul className="space-y-2">
            {open.map((i) => (
              <li key={i.id} className="rounded-lg border border-greenhouse-100 bg-white p-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <button onClick={() => onSelect(i.id)} className="font-mono text-[11px] text-greenhouse-700 hover:underline">{i.fmeaCode}</button>
                      <span className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${rpnCellClass(i.rpn)}`}>RPN {i.rpn}</span>
                      <Badge tone={CRITICALITY_TONE[i.criticality]}>{i.criticality}</Badge>
                    </div>
                    <div className="mt-0.5 text-sm font-medium text-slate-800">{i.failureMode}</div>
                    <div className="text-[11px] text-slate-500">Due: {FMEA_DUE_STAGE_LABEL[i.dueStage]}</div>
                  </div>
                  <div className="w-36 shrink-0">
                    <Select value={i.mitigationStatus} onChange={(v) => onSetStatus(i.id, v as MitigationStatus)} options={MITIGATION_STATUSES.map((s) => ({ value: s, label: MITIGATION_STATUS_LABEL[s] }))} />
                  </div>
                </div>
                {i.recommendedMitigations.length > 0 && (
                  <ul className="mt-1.5 list-disc pl-5 text-[11px] text-slate-600">
                    {i.recommendedMitigations.map((m, idx) => <li key={idx}>{m}</li>)}
                  </ul>
                )}
                <div className="mt-1.5">
                  <Button onClick={() => onSelect(i.id)}>Open item</Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
