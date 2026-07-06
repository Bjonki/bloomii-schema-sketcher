import { useMemo } from "react";
import { Gauge } from "lucide-react";
import { useProjectStore } from "@/store/useProjectStore";
import { computeReadiness } from "@/lib/readiness";
import { SectionCard } from "@/components/ui";

function barColor(score: number): string {
  if (score >= 80) return "bg-greenhouse-500";
  if (score >= 60) return "bg-leaf-500";
  if (score >= 40) return "bg-amber-400";
  return "bg-red-400";
}

export function ReadinessScore() {
  const project = useProjectStore((s) => s.project);
  const readiness = useMemo(() => computeReadiness(project), [project]);

  return (
    <SectionCard
      title="Rev 0.1 Readiness Score"
      description={readiness.label}
      actions={
        <div className="flex items-center gap-2">
          <Gauge size={18} className="text-greenhouse-600" />
          <span className="text-2xl font-bold text-greenhouse-800">{readiness.total}</span>
          <span className="text-sm text-slate-400">/ 100</span>
        </div>
      }
    >
      <div className="grid grid-cols-1 gap-x-6 gap-y-2.5 sm:grid-cols-2 lg:grid-cols-3">
        {readiness.categories.map((c) => (
          <div key={c.name}>
            <div className="mb-1 flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-600">{c.name}</span>
              <span className="text-xs font-semibold text-slate-500 tabular-nums">{c.score}</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-greenhouse-50">
              <div className={`h-full rounded-full transition-[width] duration-500 ${barColor(c.score)}`} style={{ width: `${c.score}%` }} />
            </div>
            <p className="mt-0.5 text-[10px] text-slate-400">{c.note}</p>
          </div>
        ))}
      </div>
      <p className="mt-3 rounded-md bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-700">
        This measures <strong>review readiness</strong>, not manufacture readiness. It does not imply the design is safe, certified, or ready to build.
      </p>
    </SectionCard>
  );
}
