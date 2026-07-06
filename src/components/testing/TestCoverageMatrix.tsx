import { useMemo } from "react";
import { useProjectStore } from "@/store/useProjectStore";
import { computeCoverageMatrix, coverageGaps, STAGE_SHORT } from "@/lib/testing";
import { Card } from "@/components/ui";

function cellColor(count: number): string {
  if (count === 0) return "bg-slate-50 text-slate-300";
  if (count === 1) return "bg-greenhouse-100 text-greenhouse-800";
  if (count <= 3) return "bg-greenhouse-200 text-greenhouse-900";
  return "bg-greenhouse-400 text-white";
}

/** Capability × stage coverage grid. */
export function TestCoverageMatrix({ embedded = false }: { embedded?: boolean }) {
  const plan = useProjectStore((s) => s.testPlan);
  const matrix = useMemo(() => computeCoverageMatrix(plan), [plan]);
  const gaps = useMemo(() => coverageGaps(plan), [plan]);

  const body = (
    <div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[560px] border-collapse text-sm">
          <thead>
            <tr>
              <th className="py-2 pr-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">Capability</th>
              {matrix.columns.map((c) => (
                <th key={c} className="px-2 py-2 text-center text-xs font-semibold uppercase tracking-wide text-slate-500">
                  {STAGE_SHORT[c]}
                </th>
              ))}
              <th className="px-2 py-2 text-center text-xs font-semibold uppercase tracking-wide text-slate-500">Total</th>
            </tr>
          </thead>
          <tbody>
            {matrix.rows.map((r) => (
              <tr key={r.id} className="border-t border-greenhouse-50">
                <td className="py-1.5 pr-3 text-xs font-medium text-slate-700">{r.label}</td>
                {r.cells.map((cell) => (
                  <td key={cell.column} className="px-1 py-1 text-center">
                    <span className={`inline-flex h-7 w-7 items-center justify-center rounded-md text-xs font-semibold ${cellColor(cell.count)}`}>
                      {cell.count || "·"}
                    </span>
                  </td>
                ))}
                <td className={`px-2 py-1.5 text-center text-xs font-semibold ${r.total === 0 ? "text-red-500" : "text-slate-600"}`}>{r.total}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {gaps.length > 0 && (
        <p className="mt-3 text-xs text-orange-600">
          <strong>Coverage gaps:</strong> {gaps.map((g) => g.label).join(", ")} — no test cases yet.
        </p>
      )}
    </div>
  );

  if (embedded) return body;
  return <Card className="p-4">{body}</Card>;
}
