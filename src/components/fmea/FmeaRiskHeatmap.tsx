import { buildHeatmap, rpnCellClass, type FmeaItem } from "@/lib/fmea";

/**
 * Severity (rows, high→low) × Occurrence (cols, low→high) risk heatmap.
 * Cell shade follows the max RPN in the cell; the number is the item count.
 */
export function FmeaRiskHeatmap({ items, onPick }: { items: FmeaItem[]; onPick?: (severity: number, occurrence: number) => void }) {
  const hm = buildHeatmap(items);
  return (
    <div className="overflow-x-auto">
      <div className="inline-block">
        <div className="flex">
          <div className="w-16" />
          <div className="flex-1 pb-1 text-center text-[10px] font-medium uppercase tracking-wide text-slate-400">Occurrence →</div>
        </div>
        <div className="flex">
          {/* Severity axis label */}
          <div className="flex w-6 items-center justify-center">
            <span className="rotate-180 text-[10px] font-medium uppercase tracking-wide text-slate-400" style={{ writingMode: "vertical-rl" }}>Severity →</span>
          </div>
          <div>
            {/* header row of occurrence numbers */}
            <div className="flex">
              <div className="h-6 w-10" />
              {hm.occurrences.map((o) => (
                <div key={o} className="h-6 w-8 text-center text-[10px] leading-6 text-slate-400">{o}</div>
              ))}
            </div>
            {hm.severities.map((sev) => (
              <div key={sev} className="flex">
                <div className="h-8 w-10 text-right text-[10px] leading-8 text-slate-400">{sev}</div>
                {hm.occurrences.map((occ) => {
                  const cell = hm.cell(sev, occ);
                  return (
                    <button
                      key={occ}
                      onClick={() => cell.count > 0 && onPick?.(sev, occ)}
                      title={cell.count ? `S${sev} × O${occ}: ${cell.count} item(s), max RPN ${cell.maxRpn}` : `S${sev} × O${occ}`}
                      className={`m-[1px] h-8 w-8 rounded text-[10px] font-bold ${cell.count ? rpnCellClass(cell.maxRpn) : "bg-slate-50 text-slate-200"}`}
                    >
                      {cell.count || ""}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-2 pl-16 text-[10px] text-slate-500">
          <span className="inline-flex items-center gap-1"><span className="h-3 w-3 rounded bg-greenhouse-200" /> RPN &lt; 60</span>
          <span className="inline-flex items-center gap-1"><span className="h-3 w-3 rounded bg-amber-300" /> 60–119</span>
          <span className="inline-flex items-center gap-1"><span className="h-3 w-3 rounded bg-orange-400" /> 120–199</span>
          <span className="inline-flex items-center gap-1"><span className="h-3 w-3 rounded bg-red-500" /> ≥ 200</span>
        </div>
      </div>
    </div>
  );
}
