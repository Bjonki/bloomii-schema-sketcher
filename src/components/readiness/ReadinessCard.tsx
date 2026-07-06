import { AlertOctagon, TriangleAlert, ArrowRight } from "lucide-react";
import { useProjectStore, type Section } from "@/store/useProjectStore";
import type { CategoryReadiness, ReadinessStatus } from "@/lib/readiness/readinessTypes";
import { STATUS_LABEL } from "@/lib/readiness/readinessTypes";
import { Badge, type Tone } from "@/components/ui";

const STATUS_TONE: Record<ReadinessStatus, Tone> = {
  not_started: "slate",
  weak: "orange",
  developing: "amber",
  review_ready: "green",
  blocked: "red",
};

function barColor(status: ReadinessStatus): string {
  switch (status) {
    case "review_ready": return "bg-greenhouse-500";
    case "developing": return "bg-amber-500";
    case "weak": return "bg-orange-500";
    case "blocked": return "bg-red-500";
    default: return "bg-slate-300";
  }
}

/** One readiness category card. */
export function ReadinessCard({ category }: { category: CategoryReadiness }) {
  const setSection = useProjectStore((s) => s.setSection);
  const target = category.linkedSections[0] as Section | undefined;

  return (
    <div className="rounded-xl border border-greenhouse-100 bg-white p-3 shadow-card">
      <div className="flex items-start justify-between gap-2">
        <h3 className="text-sm font-semibold text-slate-700">{category.label}</h3>
        <Badge tone={STATUS_TONE[category.status]}>{STATUS_LABEL[category.status]}</Badge>
      </div>
      <div className="mt-2 flex items-center gap-2">
        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100">
          <div className={`h-full ${barColor(category.status)}`} style={{ width: `${category.score}%` }} />
        </div>
        <span className="w-9 text-right text-xs font-semibold text-slate-500">{category.score}%</span>
      </div>

      {category.blockers.length > 0 && (
        <ul className="mt-2 space-y-0.5">
          {category.blockers.slice(0, 3).map((b, i) => (
            <li key={i} className="flex items-start gap-1.5 text-[11px] text-red-700">
              <AlertOctagon size={12} className="mt-0.5 shrink-0" /> <span>{b}</span>
            </li>
          ))}
        </ul>
      )}
      {category.blockers.length === 0 && category.warnings.length > 0 && (
        <ul className="mt-2 space-y-0.5">
          {category.warnings.slice(0, 2).map((w, i) => (
            <li key={i} className="flex items-start gap-1.5 text-[11px] text-amber-700">
              <TriangleAlert size={12} className="mt-0.5 shrink-0" /> <span>{w}</span>
            </li>
          ))}
        </ul>
      )}

      {target && (
        <button onClick={() => setSection(target)} className="mt-2 inline-flex items-center gap-1 text-[11px] font-medium text-greenhouse-700 hover:underline">
          Open <ArrowRight size={11} />
        </button>
      )}
    </div>
  );
}
