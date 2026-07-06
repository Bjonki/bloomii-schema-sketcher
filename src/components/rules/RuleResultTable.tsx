import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { Badge, Card, Select, Th } from "@/components/ui";
import {
  BLOCKING_STAGE_LABEL,
  CATEGORY_LABEL,
  RULE_STATUSES,
  SEVERITY_TONE,
  STATUS_LABEL,
  STATUS_TONE,
  type RuleResult,
  type RuleStatus,
} from "@/lib/rules";

export function RuleResultTable({ results, onSelect }: { results: RuleResult[]; onSelect: (r: RuleResult) => void }) {
  const [statusFilter, setStatusFilter] = useState<RuleStatus | "all">("all");
  const [search, setSearch] = useState("");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return results.filter((r) => (statusFilter === "all" || r.status === statusFilter) && (!q || `${r.ruleCode} ${r.title} ${r.message}`.toLowerCase().includes(q)));
  }, [results, statusFilter, search]);

  return (
    <Card className="p-3">
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <div className="flex flex-1 items-center gap-1.5 rounded-lg border border-greenhouse-100 px-2">
          <Search size={13} className="text-slate-400" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search rules…" className="w-full bg-transparent py-1.5 text-sm outline-none" />
        </div>
        <div className="w-40"><Select value={statusFilter} onChange={(v) => setStatusFilter(v as RuleStatus | "all")} options={[{ value: "all", label: "All statuses" }, ...RULE_STATUSES.map((s) => ({ value: s, label: STATUS_LABEL[s] }))]} /></div>
      </div>
      <div className="overflow-x-auto rounded-xl border border-greenhouse-100 bg-white">
        <table className="w-full min-w-[880px] border-collapse text-sm">
          <thead><tr className="border-b border-greenhouse-100"><Th>Rule</Th><Th>Title</Th><Th>Severity</Th><Th>Status</Th><Th>Blocking</Th><Th>Nodes</Th><Th>Suggested fix</Th></tr></thead>
          <tbody>
            {filtered.map((r) => (
              <tr key={r.id} className="cursor-pointer border-b border-greenhouse-50 align-top hover:bg-greenhouse-50/60" onClick={() => onSelect(r)}>
                <td className="whitespace-nowrap py-2 pl-3 pr-3 font-mono text-[11px] text-slate-500">{r.ruleCode}</td>
                <td className="py-2 pr-3 text-xs text-slate-700">{r.title}<div className="text-[10px] text-slate-400">{CATEGORY_LABEL[r.category]}</div></td>
                <td className="py-2 pr-3"><Badge tone={SEVERITY_TONE[r.severity]}>{r.severity}</Badge></td>
                <td className="py-2 pr-3"><Badge tone={STATUS_TONE[r.status]}>{STATUS_LABEL[r.status]}</Badge>{r.suppressionId && <div className="text-[9px] text-violet-600">suppressed</div>}</td>
                <td className="py-2 pr-3 text-[11px] text-slate-500">{r.blockingStage === "none" ? "—" : BLOCKING_STAGE_LABEL[r.blockingStage]}</td>
                <td className="py-2 pr-3 text-[11px] text-slate-500">{r.affectedNodeIds.length || "—"}</td>
                <td className="py-2 pr-3 text-[11px] text-slate-500">{r.status === "pass" || r.status === "not_applicable" ? "—" : r.suggestedFixes[0] ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-1.5 text-[11px] text-slate-400">{filtered.length} of {results.length} rule result(s).</p>
    </Card>
  );
}
