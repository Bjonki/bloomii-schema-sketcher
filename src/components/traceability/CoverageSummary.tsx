import { ShieldCheck, ListChecks, FlaskConical, AlertTriangle, Ban } from "lucide-react";
import { Card } from "@/components/ui";
import type { CoverageSummaryResult, GapSummary } from "@/lib/traceability";

function StatCard({ icon, label, value, sub, tone }: { icon: React.ReactNode; label: string; value: string; sub?: string; tone: string }) {
  return (
    <Card className="p-3">
      <div className="flex items-center gap-2.5">
        <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${tone}`}>{icon}</span>
        <div className="min-w-0">
          <div className="text-lg font-bold leading-none text-slate-800">{value}</div>
          <div className="mt-0.5 text-[11px] leading-tight text-slate-500">{label}</div>
          {sub && <div className="mt-0.5 text-[10px] leading-tight text-slate-400">{sub}</div>}
        </div>
      </div>
    </Card>
  );
}

export function CoverageSummary({ summary, gaps }: { summary: CoverageSummaryResult; gaps: GapSummary }) {
  const scoreTone =
    summary.averageScore >= 75 ? "bg-greenhouse-100 text-greenhouse-700" : summary.averageScore >= 45 ? "bg-amber-100 text-amber-700" : "bg-red-100 text-red-700";
  return (
    <div className="grid grid-cols-2 gap-2.5 md:grid-cols-3 lg:grid-cols-6">
      <StatCard icon={<ShieldCheck size={18} />} label="Average coverage" value={`${summary.averageScore}`} sub={`${summary.fullyCovered} fully covered`} tone={scoreTone} />
      <StatCard icon={<ListChecks size={18} />} label="Must covered" value={`${summary.mustCovered}/${summary.mustTotal}`} sub={`${summary.mustUncovered} to cover`} tone="bg-sky-100 text-sky-700" />
      <StatCard icon={<FlaskConical size={18} />} label="Without tests" value={`${summary.withoutTests}`} tone={summary.withoutTests ? "bg-amber-100 text-amber-700" : "bg-greenhouse-100 text-greenhouse-700"} />
      <StatCard icon={<AlertTriangle size={18} />} label="No implementation" value={`${summary.withoutImplementation}`} tone={summary.withoutImplementation ? "bg-red-100 text-red-700" : "bg-greenhouse-100 text-greenhouse-700"} />
      <StatCard icon={<Ban size={18} />} label="Exclusions verified" value={`${summary.exclusionsVerified}/${summary.exclusionsTotal}`} tone={summary.exclusionsVerified === summary.exclusionsTotal ? "bg-greenhouse-100 text-greenhouse-700" : "bg-red-100 text-red-700"} />
      <StatCard icon={<AlertTriangle size={18} />} label="Gaps" value={`${gaps.total}`} sub={`${gaps.critical} critical · ${gaps.error} error`} tone={gaps.critical ? "bg-red-100 text-red-700" : gaps.error ? "bg-orange-100 text-orange-700" : "bg-greenhouse-100 text-greenhouse-700"} />
    </div>
  );
}
