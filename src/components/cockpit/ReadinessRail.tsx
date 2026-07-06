import { Card, Badge } from "@/components/ui";
import {
  STATUS_LABEL,
  STATUS_TONE,
  type EngineeringReadinessCategory,
} from "@/lib/cockpit";
import type { Section as StoreSection } from "@/store/useProjectStore";

function scoreBarColor(status: EngineeringReadinessCategory["status"]): string {
  switch (status) {
    case "review_ready": return "bg-greenhouse-500";
    case "developing": return "bg-amber-400";
    case "weak": return "bg-orange-400";
    case "blocked": return "bg-red-500";
    default: return "bg-slate-300";
  }
}

function ReadinessCell({ category, onOpen }: { category: EngineeringReadinessCategory; onOpen: (s: StoreSection) => void }) {
  return (
    <button
      onClick={() => onOpen(category.linkedSection as StoreSection)}
      className="flex flex-col rounded-lg border border-greenhouse-100 bg-white p-2.5 text-left transition-colors hover:border-greenhouse-300"
    >
      <div className="flex items-start justify-between gap-1">
        <span className="text-xs font-semibold text-slate-700">{category.title}</span>
        <Badge tone={STATUS_TONE[category.status]}>{STATUS_LABEL[category.status]}</Badge>
      </div>
      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
        <div className={`h-full ${scoreBarColor(category.status)}`} style={{ width: `${category.score}%` }} />
      </div>
      <div className="mt-1 flex items-center justify-between text-[10px] text-slate-400">
        <span>{category.score}%</span>
        {category.blockers.length > 0 && <span className="text-red-500">{category.blockers.length} blocker(s)</span>}
      </div>
    </button>
  );
}

export function ReadinessRail({ categories, onOpen }: { categories: EngineeringReadinessCategory[]; onOpen: (s: StoreSection) => void }) {
  return (
    <Card className="p-4">
      <h3 className="mb-2.5 text-sm font-semibold text-slate-700">Engineering readiness rail</h3>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">
        {categories.map((c) => <ReadinessCell key={c.id} category={c} onOpen={onOpen} />)}
      </div>
    </Card>
  );
}
