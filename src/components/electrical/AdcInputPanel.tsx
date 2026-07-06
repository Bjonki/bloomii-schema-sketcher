import { useProjectStore } from "@/store/useProjectStore";
import { Card, NoteList, NumField, TextInput, Toggle } from "@/components/ui";
import { computeAdc, sortWarnings } from "@/lib/electrical";

export function AdcInputPanel() {
  const input = useProjectStore((s) => s.adcInput);
  const update = useProjectStore((s) => s.updateAdcInput);
  const a = computeAdc(input);

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <Card className="space-y-3 p-4">
        <h3 className="text-sm font-semibold text-greenhouse-800">Inputs</h3>
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-600">Input name</span>
          <TextInput value={input.inputName} onChange={(e) => update({ inputName: e.target.value })} />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <NumField label="ADC resolution" unit="bits" value={input.adcResolutionBits} onChange={(v) => update({ adcResolutionBits: v })} />
          <NumField label="ADC reference" unit="V" value={input.adcReferenceVoltage} onChange={(v) => update({ adcReferenceVoltage: v })} />
          <NumField label="Expected min" unit="V" value={input.expectedMinVoltage} onChange={(v) => update({ expectedMinVoltage: v })} />
          <NumField label="Expected max" unit="V" value={input.expectedMaxVoltage} onChange={(v) => update({ expectedMaxVoltage: v })} />
          <NumField label="Series resistance" unit="Ω" value={input.seriesResistanceOhms} onChange={(v) => update({ seriesResistanceOhms: v })} />
          <NumField label="Filter resistance" unit="Ω" value={input.filterResistanceOhms} onChange={(v) => update({ filterResistanceOhms: v })} />
          <NumField label="Filter capacitance" unit="µF" value={input.filterCapacitanceUf} onChange={(v) => update({ filterCapacitanceUf: v })} />
        </div>
        <Toggle checked={input.usesAdc2WithWifi} onChange={(c) => update({ usesAdc2WithWifi: c })} label="Input is on an ADC2 pin" hint="ADC2 is unusable while Wi-Fi is active — should be OFF for the soil input." />
      </Card>

      <Card className="space-y-3 p-4">
        <h3 className="text-sm font-semibold text-greenhouse-800">Estimate</h3>
        <div className="grid grid-cols-2 gap-2 text-center">
          <div className="rounded-lg bg-greenhouse-50 p-2"><div className="text-lg font-bold text-slate-800">{a.minCount}–{a.maxCount}</div><div className="text-[10px] text-slate-500">Counts (of {a.adcCountMax})</div></div>
          <div className="rounded-lg bg-greenhouse-50 p-2"><div className="text-lg font-bold text-slate-800">{a.rcTimeConstantMs}</div><div className="text-[10px] text-slate-500">RC τ (ms)</div></div>
          <div className="col-span-2 rounded-lg bg-greenhouse-50 p-2"><div className="text-lg font-bold text-slate-800">{a.recommendedSettlingTimeMs} ms</div><div className="text-[10px] text-slate-500">Recommended settling (≈ 5τ) — reflect in firmware</div></div>
        </div>
        <NoteList items={sortWarnings(a.warnings)} />
      </Card>
    </div>
  );
}
