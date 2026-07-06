import { useProjectStore } from "@/store/useProjectStore";
import { NoteList, NumField, Select, Card } from "@/components/ui";
import { REGULATOR_TYPES, REGULATOR_TYPE_LABEL, computeRegulator, sortWarnings, type RegulatorType } from "@/lib/electrical";

export function RegulatorSizingPanel() {
  const input = useProjectStore((s) => s.regulatorInput);
  const update = useProjectStore((s) => s.updateRegulatorInput);
  const r = computeRegulator(input);

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <Card className="space-y-3 p-4">
        <h3 className="text-sm font-semibold text-greenhouse-800">Scenario inputs</h3>
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-600">Regulator type</span>
          <Select value={input.regulatorType} onChange={(v) => update({ regulatorType: v as RegulatorType })} options={REGULATOR_TYPES.map((t) => ({ value: t, label: REGULATOR_TYPE_LABEL[t] }))} />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <NumField label="Input voltage" unit="V" value={input.inputVoltage} onChange={(v) => update({ inputVoltage: v })} />
          <NumField label="Output voltage" unit="V" value={input.outputVoltage} onChange={(v) => update({ outputVoltage: v })} />
          <NumField label="Load current" unit="mA" value={input.loadCurrentMa} onChange={(v) => update({ loadCurrentMa: v })} />
          {input.regulatorType === "buck" && <NumField label="Efficiency" unit="%" value={input.efficiencyPercent} onChange={(v) => update({ efficiencyPercent: v })} />}
          {input.regulatorType !== "buck" && <NumField label="Dropout voltage" unit="V" value={input.dropoutVoltage} onChange={(v) => update({ dropoutVoltage: v })} />}
          <NumField label="Thermal resistance θJA" unit="°C/W" value={input.thermalResistanceCPerW} onChange={(v) => update({ thermalResistanceCPerW: v })} />
          <NumField label="Ambient temperature" unit="°C" value={input.ambientTempC} onChange={(v) => update({ ambientTempC: v })} hint="Use the hot-day greenhouse ambient for headroom." />
        </div>
      </Card>

      <Card className="space-y-3 p-4">
        <h3 className="text-sm font-semibold text-greenhouse-800">Estimate</h3>
        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded-lg bg-greenhouse-50 p-2"><div className="text-lg font-bold text-slate-800">{r.powerDissipationW}</div><div className="text-[10px] text-slate-500">Dissipation (W)</div></div>
          <div className="rounded-lg bg-greenhouse-50 p-2"><div className="text-lg font-bold text-slate-800">{r.estimatedTempRiseC}</div><div className="text-[10px] text-slate-500">Temp rise (°C)</div></div>
          <div className="rounded-lg bg-greenhouse-50 p-2"><div className="text-lg font-bold text-slate-800">{r.estimatedJunctionTempC}</div><div className="text-[10px] text-slate-500">Junction (°C)</div></div>
        </div>
        <p className="rounded-lg bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-800">Placement: keep the regulator away from the temp/RH sensor — its heat biases readings.</p>
        <NoteList items={sortWarnings(r.warnings)} />
      </Card>
    </div>
  );
}
