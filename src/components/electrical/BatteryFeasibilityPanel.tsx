import { useProjectStore } from "@/store/useProjectStore";
import { Badge, Card, NoteList, NumField } from "@/components/ui";
import { BATTERY_CONCLUSION_LABEL, BATTERY_CONCLUSION_TONE, computeBattery, sortWarnings } from "@/lib/electrical";

export function BatteryFeasibilityPanel() {
  const input = useProjectStore((s) => s.batteryInput);
  const update = useProjectStore((s) => s.updateBatteryInput);
  const b = computeBattery(input);

  return (
    <div className="space-y-3">
      <div className="flex items-start gap-2 rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-xs text-sky-800">
        <span><strong>Feasibility only.</strong> Bloomii Rev 0.1 is USB-first. This estimates whether a battery could work; it does not commit the design to one. A rechargeable battery + charger should stay a separate, intentional sub-project.</span>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card className="space-y-3 p-4">
          <h3 className="text-sm font-semibold text-greenhouse-800">Inputs</h3>
          <div className="grid grid-cols-2 gap-3">
            <NumField label="Battery capacity" unit="mAh" value={input.batteryCapacityMah} onChange={(v) => update({ batteryCapacityMah: v })} />
            <NumField label="Nominal voltage" unit="V" value={input.nominalVoltage} onChange={(v) => update({ nominalVoltage: v })} />
            <NumField label="Regulator efficiency" unit="%" value={input.regulatorEfficiencyPercent} onChange={(v) => update({ regulatorEfficiencyPercent: v })} />
            <NumField label="Active current" unit="mA" value={input.averageActiveCurrentMa} onChange={(v) => update({ averageActiveCurrentMa: v })} />
            <NumField label="Sleep current" unit="mA" value={input.sleepCurrentMa} onChange={(v) => update({ sleepCurrentMa: v })} />
            <NumField label="Wake active time" unit="s" value={input.wakeActiveSeconds} onChange={(v) => update({ wakeActiveSeconds: v })} />
            <NumField label="Telemetry interval" unit="min" value={input.telemetryIntervalMinutes} onChange={(v) => update({ telemetryIntervalMinutes: v })} />
          </div>
        </Card>

        <Card className="space-y-3 p-4">
          <h3 className="text-sm font-semibold text-greenhouse-800">Estimate</h3>
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-lg bg-greenhouse-50 p-2"><div className="text-lg font-bold text-slate-800">{b.effectiveAverageCurrentMa}</div><div className="text-[10px] text-slate-500">Eff. avg (mA)</div></div>
            <div className="rounded-lg bg-greenhouse-50 p-2"><div className="text-lg font-bold text-slate-800">{b.estimatedRuntimeHours}</div><div className="text-[10px] text-slate-500">Runtime (h)</div></div>
            <div className="rounded-lg bg-greenhouse-50 p-2"><div className="text-lg font-bold text-slate-800">{b.estimatedRuntimeDays}</div><div className="text-[10px] text-slate-500">Runtime (days)</div></div>
          </div>
          <div><Badge tone={BATTERY_CONCLUSION_TONE[b.conclusion]}>Conclusion: {BATTERY_CONCLUSION_LABEL[b.conclusion]}</Badge></div>
          <NoteList items={sortWarnings(b.warnings)} />
        </Card>
      </div>
    </div>
  );
}
