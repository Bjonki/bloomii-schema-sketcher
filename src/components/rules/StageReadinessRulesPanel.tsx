import { Card, Badge } from "@/components/ui";
import {
  BLOCKING_STAGE_LABEL,
  SEVERITY_TONE,
  blockersForStage,
  type BlockingStage,
  type RuleResult,
} from "@/lib/rules";

const STAGES: BlockingStage[] = ["expert_review", "pcb_prep", "pcb_manufacture", "bringup", "greenhouse_test", "pilot"];

export function StageReadinessRulesPanel({ results, onSelect }: { results: RuleResult[]; onSelect: (r: RuleResult) => void }) {
  return (
    <div className="space-y-3">
      <p className="text-xs text-slate-500">Which rule failures block each stage. A stage is ready when its list is empty (for the captured design data).</p>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {STAGES.map((stage) => {
          const items = blockersForStage(results, stage);
          return (
            <Card key={stage} className="p-3">
              <div className="mb-1.5 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-700">{BLOCKING_STAGE_LABEL[stage]}</h3>
                <Badge tone={items.length ? "red" : "green"}>{items.length ? `${items.length} blocker(s)` : "clear"}</Badge>
              </div>
              {items.length === 0 ? (
                <p className="text-xs text-greenhouse-600">No blockers for this stage.</p>
              ) : (
                <ul className="space-y-1">
                  {items.map((r) => (
                    <li key={r.id}>
                      <button onClick={() => onSelect(r)} className="flex w-full items-start gap-1.5 text-left text-xs hover:underline">
                        <Badge tone={SEVERITY_TONE[r.severity]}>{r.severity}</Badge>
                        <span className="font-mono text-[10px] text-slate-400">{r.ruleCode}</span>
                        <span className="text-slate-700">{r.message}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          );
        })}
      </div>
    </div>
  );
}
