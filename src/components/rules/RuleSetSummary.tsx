import { Card, Badge } from "@/components/ui";
import {
  BLOCKING_STAGES,
  BLOCKING_STAGE_LABEL,
  SEVERITY_TONE,
  type RuleResult,
  type RuleSummary,
} from "@/lib/rules";

function Stat({ label, value, tone }: { label: string; value: number | string; tone?: string }) {
  return (
    <Card className="p-3">
      <div className="text-[11px] text-slate-500">{label}</div>
      <div className={`mt-0.5 text-2xl font-bold ${tone ?? "text-greenhouse-800"}`}>{value}</div>
    </Card>
  );
}

export function RuleSetSummary({ summary, onSelect }: { summary: RuleSummary; onSelect: (r: RuleResult) => void }) {
  const blockingStages = BLOCKING_STAGES.filter((s) => s !== "none" && summary.blockersByStage[s] > 0);
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2.5 md:grid-cols-3 xl:grid-cols-6">
        <Stat label="Rules (this stage)" value={summary.totalRules} />
        <Stat label="Pass" value={summary.pass} tone="text-greenhouse-700" />
        <Stat label="Fail" value={summary.fail} tone={summary.fail ? "text-red-600" : undefined} />
        <Stat label="Warning" value={summary.warning} tone={summary.warning ? "text-amber-600" : undefined} />
        <Stat label="Suppressed" value={summary.suppressed} tone={summary.suppressed ? "text-violet-600" : undefined} />
        <Stat label="N/A" value={summary.notApplicable} />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card className="p-4">
          <h3 className="mb-2 text-sm font-semibold text-slate-700">Blockers by stage</h3>
          {blockingStages.length === 0 ? (
            <p className="text-xs text-greenhouse-600">No blocking failures at any stage.</p>
          ) : (
            <ul className="space-y-1">
              {blockingStages.map((s) => (
                <li key={s} className="flex items-center justify-between text-xs">
                  <span className="text-slate-600">{BLOCKING_STAGE_LABEL[s]}</span>
                  <Badge tone="red">{summary.blockersByStage[s]}</Badge>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-2 text-[11px] text-slate-400">Readiness impact (blockers active at the current stage): <strong>{summary.readinessImpact}</strong></p>
        </Card>

        <Card className="p-4">
          <h3 className="mb-2 text-sm font-semibold text-slate-700">Top critical failures</h3>
          {summary.topCritical.length === 0 ? (
            <p className="text-xs text-greenhouse-600">No critical failures.</p>
          ) : (
            <ul className="space-y-1">
              {summary.topCritical.map((r) => (
                <li key={r.id}>
                  <button onClick={() => onSelect(r)} className="flex w-full items-center gap-1.5 text-left text-xs hover:underline">
                    <Badge tone={SEVERITY_TONE[r.severity]}>{r.severity}</Badge>
                    <span className="font-mono text-[10px] text-slate-400">{r.ruleCode}</span>
                    <span className="text-slate-700">{r.title}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
