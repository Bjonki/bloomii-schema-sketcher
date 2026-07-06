import type { PilotReadinessResult } from "@/lib/pilot";
import { Card } from "@/components/ui";

function barColor(score: number): string {
  if (score >= 75) return "bg-greenhouse-500";
  if (score >= 50) return "bg-amber-500";
  return "bg-orange-500";
}

/** Pilot readiness score — 9 categories + total. Not commercial readiness. */
export function PilotReadinessScore({ readiness, embedded = false }: { readiness: PilotReadinessResult; embedded?: boolean }) {
  const ring = readiness.total >= 75 ? "text-greenhouse-600" : readiness.total >= 50 ? "text-amber-600" : "text-orange-600";

  const body = (
    <div>
      <div className="mb-3 flex items-center gap-4">
        <div className={`flex h-16 w-16 shrink-0 items-center justify-center rounded-full border-4 border-current text-xl font-bold ${ring}`}>
          {readiness.total}
        </div>
        <div>
          <div className="text-sm font-semibold text-slate-700">Overall pilot readiness</div>
          <div className="text-xs text-slate-500">{readiness.label}</div>
          <div className="mt-1 flex gap-2 text-[11px]">
            <span className={readiness.canBenchRun ? "text-greenhouse-600" : "text-orange-600"}>Bench run: {readiness.canBenchRun ? "ready" : "not yet"}</span>
            <span className={readiness.canPilot ? "text-greenhouse-600" : "text-orange-600"}>Pilot: {readiness.canPilot ? "ready" : "not yet"}</span>
          </div>
        </div>
      </div>
      <div className="space-y-1.5">
        {readiness.categories.map((c) => (
          <div key={c.name}>
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-medium text-slate-600">{c.name}</span>
              <span className="text-slate-400">{c.score}% · {c.note}</span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
              <div className={`h-full ${barColor(c.score)}`} style={{ width: `${c.score}%` }} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );

  if (embedded) return body;
  return <Card className="p-4">{body}</Card>;
}
