import { Bug } from "lucide-react";
import { Badge } from "@/components/ui";
import type { IntelligenceState } from "@/lib/intelligence";

function Row({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="flex items-center justify-between border-b border-greenhouse-50 py-1 text-xs last:border-0">
      <span className="text-slate-500">{label}</span>
      <span className="font-mono font-medium text-slate-700">{value}</span>
    </div>
  );
}

export function IntelligenceDebugPanel({ state }: { state: IntelligenceState }) {
  const s = state.stats;
  return (
    <div className="rounded-xl border border-greenhouse-100 bg-white p-3">
      <div className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-slate-700"><Bug size={15} className="text-violet-600" /> Intelligence debug</div>
      <Row label="Graph nodes" value={s.graphNodeCount} />
      <Row label="Graph edges" value={s.graphEdgeCount} />
      <Row label="Rules evaluated" value={s.ruleEvaluationCount} />
      <Row label="Graph health issues" value={s.healthIssueCount} />
      <Row label="Stale artifacts" value={s.staleCount} />
      <Row label="Rebuild time" value={`${s.evaluationMs} ms`} />
      <Row label="Last rebuild" value={s.lastRebuild.slice(11, 19)} />
      <Row label="Current revision" value={state.currentRevisionId || "—"} />
      <div className="mt-2">
        <div className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-slate-500">Warnings</div>
        {s.warnings.length === 0 ? (
          <p className="text-xs text-greenhouse-600">No intelligence warnings.</p>
        ) : (
          <ul className="space-y-1">
            {s.warnings.map((w, i) => <li key={i} className="flex items-center gap-1.5 text-xs text-slate-600"><Badge tone="amber">warn</Badge>{w}</li>)}
          </ul>
        )}
      </div>
    </div>
  );
}
