import { Plus, Trash2 } from "lucide-react";
import { useProjectStore } from "@/store/useProjectStore";
import { Badge, Button, TextInput, Th } from "@/components/ui";
import {
  CONFIDENCE_LABEL,
  CONFIDENCES,
  computePowerBudget,
  type Confidence,
} from "@/lib/electrical";

function num(v: string): number {
  const n = parseFloat(v);
  return Number.isFinite(n) ? n : 0;
}

export function PowerBudgetTable() {
  const consumers = useProjectStore((s) => s.powerConsumers);
  const assumptions = useProjectStore((s) => s.electricalAssumptions);
  const railName = "3V3_LOGIC";
  const update = useProjectStore((s) => s.updatePowerConsumer);
  const add = useProjectStore((s) => s.addPowerConsumer);
  const remove = useProjectStore((s) => s.removePowerConsumer);

  const budget = computePowerBudget(consumers, assumptions, railName, 3.3);

  return (
    <div className="space-y-3">
      <div className="overflow-x-auto rounded-xl border border-greenhouse-100 bg-white">
        <table className="w-full min-w-[820px] border-collapse text-sm">
          <thead>
            <tr className="border-b border-greenhouse-100">
              <Th>Consumer</Th>
              <Th>Active mA</Th>
              <Th>Peak mA</Th>
              <Th>Sleep mA</Th>
              <Th>Duty %</Th>
              <Th>Confidence</Th>
              <Th></Th>
            </tr>
          </thead>
          <tbody>
            {consumers.map((c) => (
              <tr key={c.id} className="border-b border-greenhouse-50">
                <td className="py-1.5 pl-3 pr-2"><TextInput value={c.name} onChange={(e) => update(c.id, { name: e.target.value })} className="min-w-[150px]" /></td>
                <td className="py-1.5 pr-2"><TextInput type="number" value={c.activeCurrentMa} onChange={(e) => update(c.id, { activeCurrentMa: num(e.target.value) })} className="w-20" /></td>
                <td className="py-1.5 pr-2"><TextInput type="number" value={c.peakCurrentMa} onChange={(e) => update(c.id, { peakCurrentMa: num(e.target.value) })} className="w-20" /></td>
                <td className="py-1.5 pr-2"><TextInput type="number" value={c.sleepCurrentMa} onChange={(e) => update(c.id, { sleepCurrentMa: num(e.target.value) })} className="w-20" /></td>
                <td className="py-1.5 pr-2"><TextInput type="number" value={c.activeDutyCyclePercent} onChange={(e) => update(c.id, { activeDutyCyclePercent: num(e.target.value) })} className="w-16" /></td>
                <td className="py-1.5 pr-2">
                  <select value={c.confidence} onChange={(e) => update(c.id, { confidence: e.target.value as Confidence })} className="rounded-lg border border-greenhouse-100 px-1.5 py-1 text-xs">
                    {CONFIDENCES.map((cf) => <option key={cf} value={cf}>{CONFIDENCE_LABEL[cf]}</option>)}
                  </select>
                </td>
                <td className="py-1.5 pr-3 text-right"><button onClick={() => remove(c.id)} className="text-slate-300 hover:text-red-500"><Trash2 size={14} /></button></td>
              </tr>
            ))}
            <tr className="bg-greenhouse-50/50 font-semibold">
              <td className="py-2 pl-3 text-xs text-slate-600">Totals</td>
              <td className="py-2 pr-2 text-xs text-slate-700">{budget.totalActiveCurrentMa}</td>
              <td className="py-2 pr-2 text-xs text-slate-700">{budget.totalPeakCurrentMa}</td>
              <td className="py-2 pr-2 text-xs text-slate-400" colSpan={2}>avg {budget.totalEstimatedAverageCurrentMa} mA</td>
              <td className="py-2 pr-2 text-xs text-slate-400" colSpan={2}>rec reg ≥ {budget.recommendedRegulatorCurrentMa} mA</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={add}><Plus size={13} /> Add consumer</Button>
        <Badge tone={budget.marginPercent < 20 ? "amber" : "green"}>Margin vs rating: {budget.marginPercent}%</Badge>
        <span className="text-xs text-slate-500">Assumed regulator rating {budget.ratedRegulatorCurrentMa} mA</span>
      </div>

      {budget.warnings.length > 0 && (
        <ul className="space-y-1">
          {budget.warnings.map((w) => (
            <li key={w.id} className={`rounded-lg border px-2.5 py-1.5 text-xs ${w.severity === "critical" ? "border-red-200 bg-red-50 text-red-700" : w.severity === "warning" ? "border-amber-200 bg-amber-50 text-amber-800" : "border-sky-200 bg-sky-50 text-sky-800"}`}>
              <strong>{w.severity.toUpperCase()}:</strong> {w.message}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
