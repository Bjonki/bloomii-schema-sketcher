import { AlertOctagon, ShieldCheck, GitCompareArrows } from "lucide-react";
import type { BlockingIssue, ConsistencyIssue } from "@/lib/readiness/readinessTypes";
import { Card, SeverityDot } from "@/components/ui";

/** Blocking issues + cross-module consistency issues. */
export function BlockingIssueList({ blocking, consistency, embedded = false }: { blocking: BlockingIssue[]; consistency: ConsistencyIssue[]; embedded?: boolean }) {
  const body = (
    <div className="space-y-4">
      <div>
        <h3 className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-slate-700">
          <AlertOctagon size={15} className="text-red-600" /> Blocking issues
        </h3>
        {blocking.length === 0 ? (
          <p className="flex items-center gap-1.5 text-xs text-greenhouse-600"><ShieldCheck size={14} /> No blocking issues in the review cluster.</p>
        ) : (
          <ul className="space-y-1.5">
            {blocking.map((b) => (
              <li key={b.id} className="flex items-start gap-2 text-xs text-slate-600">
                <span className="mt-0.5"><SeverityDot severity="critical" /></span>
                <span><strong className="text-slate-700">{b.message}</strong> <span className="text-slate-400">{b.recommendation}</span></span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div>
        <h3 className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-slate-700">
          <GitCompareArrows size={15} className="text-sky-600" /> Cross-module consistency
        </h3>
        {consistency.length === 0 ? (
          <p className="text-xs text-greenhouse-600">Modules are consistent.</p>
        ) : (
          <ul className="space-y-1.5">
            {consistency.map((c) => (
              <li key={c.id} className="flex items-start gap-2 text-xs text-slate-600">
                <span className="mt-0.5"><SeverityDot severity={c.severity === "error" ? "critical" : c.severity === "warning" ? "warning" : "info"} /></span>
                <span><strong className="text-slate-700">{c.area}:</strong> {c.message} <span className="text-slate-400">{c.recommendation}</span></span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
  if (embedded) return body;
  return <Card className="p-4">{body}</Card>;
}
