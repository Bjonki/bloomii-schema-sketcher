import {
  coverageSummary,
  itemsWithoutPcbConstraints,
  itemsWithoutRequirements,
  testCoverageGaps,
  type FmeaItem,
} from "@/lib/fmea";

function Bar({ label, pct, tone }: { label: string; pct: number; tone: string }) {
  return (
    <div>
      <div className="flex items-center justify-between text-xs text-slate-600">
        <span>{label}</span>
        <span className="font-semibold">{pct}%</span>
      </div>
      <div className="mt-0.5 h-2 overflow-hidden rounded-full bg-slate-100">
        <div className={`h-full rounded-full ${tone}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export function FmeaCoveragePanel({ items, onSelect }: { items: FmeaItem[]; onSelect: (id: string) => void }) {
  const cov = coverageSummary(items);
  const gaps = testCoverageGaps(items);
  const noReq = itemsWithoutRequirements(items);
  const noPcb = itemsWithoutPcbConstraints(items).filter((i) => i.criticality === "critical" || i.criticality === "high");

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Bar label="Test coverage" pct={cov.testCoveragePct} tone={cov.testCoveragePct >= 75 ? "bg-greenhouse-500" : cov.testCoveragePct >= 40 ? "bg-amber-400" : "bg-red-400"} />
        <Bar label="Requirement coverage" pct={cov.requirementCoveragePct} tone={cov.requirementCoveragePct >= 75 ? "bg-greenhouse-500" : cov.requirementCoveragePct >= 40 ? "bg-amber-400" : "bg-red-400"} />
        <Bar label="Mitigated" pct={cov.mitigatedPct} tone={cov.mitigatedPct >= 75 ? "bg-greenhouse-500" : cov.mitigatedPct >= 40 ? "bg-amber-400" : "bg-red-400"} />
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div>
          <h4 className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">High/critical without tests ({gaps.length})</h4>
          {gaps.length === 0 ? <p className="text-xs text-greenhouse-600">All high/critical items have tests.</p> : (
            <ul className="space-y-0.5">
              {gaps.map((i) => <li key={i.id}><button onClick={() => onSelect(i.id)} className="text-xs text-red-600 hover:underline">{i.fmeaCode} — {i.failureMode}</button></li>)}
            </ul>
          )}
        </div>
        <div>
          <h4 className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Layout-sensitive without PCB ({noPcb.length})</h4>
          {noPcb.length === 0 ? <p className="text-xs text-greenhouse-600">Covered.</p> : (
            <ul className="space-y-0.5">
              {noPcb.map((i) => <li key={i.id}><button onClick={() => onSelect(i.id)} className="text-xs text-amber-700 hover:underline">{i.fmeaCode} — {i.failureMode}</button></li>)}
            </ul>
          )}
        </div>
        <div>
          <h4 className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Without requirement ({noReq.length})</h4>
          {noReq.length === 0 ? <p className="text-xs text-greenhouse-600">All items linked to a requirement.</p> : (
            <ul className="space-y-0.5">
              {noReq.map((i) => <li key={i.id}><button onClick={() => onSelect(i.id)} className="text-xs text-slate-600 hover:underline">{i.fmeaCode} — {i.failureMode}</button></li>)}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
