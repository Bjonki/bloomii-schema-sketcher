import { SeverityDot } from "@/components/ui";
import type { HardwareRequirement, TraceabilityGap } from "@/lib/traceability";

export function TraceabilityGapList({
  gaps,
  requirements,
  onSelectRequirement,
}: {
  gaps: TraceabilityGap[];
  requirements: HardwareRequirement[];
  onSelectRequirement: (id: string) => void;
}) {
  if (gaps.length === 0) {
    return <p className="rounded-lg border border-greenhouse-100 bg-greenhouse-50 px-3 py-6 text-center text-sm text-greenhouse-700">No traceability gaps detected. Every requirement is implemented, tested and constrained.</p>;
  }
  const codeOf = (id: string) => requirements.find((r) => r.id === id)?.requirementCode;
  return (
    <ul className="space-y-1.5">
      {gaps.map((g) => {
        const code = codeOf(g.requirementId);
        return (
          <li key={g.id} className="rounded-lg border border-greenhouse-100 bg-white px-3 py-2">
            <div className="flex items-start gap-2">
              <span className="mt-1.5">
                <SeverityDot severity={g.severity} />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  {code && (
                    <button onClick={() => onSelectRequirement(g.requirementId)} className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-600 hover:bg-slate-200">
                      {code}
                    </button>
                  )}
                  <span className="text-sm font-medium text-slate-700">{g.title}</span>
                  <span className="rounded-full bg-slate-50 px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-slate-400">{g.gapType.replace(/_/g, " ")}</span>
                </div>
                <p className="mt-0.5 text-xs text-slate-500">{g.description}</p>
                <p className="mt-0.5 text-xs text-greenhouse-700">→ {g.recommendation}</p>
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
