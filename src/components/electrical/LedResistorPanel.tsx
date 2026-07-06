import { useProjectStore } from "@/store/useProjectStore";
import { Card, NoteList, NumField } from "@/components/ui";
import { computeLed, sortWarnings } from "@/lib/electrical";

export function LedResistorPanel() {
  const input = useProjectStore((s) => s.ledInput);
  const update = useProjectStore((s) => s.updateLedInput);
  const l = computeLed(input);

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <Card className="space-y-3 p-4">
        <h3 className="text-sm font-semibold text-greenhouse-800">Inputs</h3>
        <div className="grid grid-cols-2 gap-3">
          <NumField label="Supply voltage" unit="V" value={input.supplyVoltage} onChange={(v) => update({ supplyVoltage: v })} />
          <NumField label="LED forward voltage" unit="V" value={input.ledForwardVoltage} onChange={(v) => update({ ledForwardVoltage: v })} />
          <NumField label="Target current" unit="mA" value={input.targetCurrentMa} onChange={(v) => update({ targetCurrentMa: v })} hint="1–3 mA is a subtle status indicator." />
        </div>
      </Card>

      <Card className="space-y-3 p-4">
        <h3 className="text-sm font-semibold text-greenhouse-800">Result</h3>
        <div className="grid grid-cols-2 gap-2 text-center">
          <div className="rounded-lg bg-greenhouse-50 p-2"><div className="text-lg font-bold text-slate-800">{l.calculatedResistorOhms} Ω</div><div className="text-[10px] text-slate-500">Calculated</div></div>
          <div className="rounded-lg bg-greenhouse-50 p-2"><div className="text-lg font-bold text-slate-800">{l.nearestStandardOhms} Ω</div><div className="text-[10px] text-slate-500">Nearest E12</div></div>
          <div className="rounded-lg bg-greenhouse-50 p-2"><div className="text-lg font-bold text-slate-800">{l.actualCurrentMa} mA</div><div className="text-[10px] text-slate-500">Actual current</div></div>
          <div className="rounded-lg bg-greenhouse-50 p-2"><div className="text-lg font-bold text-slate-800">{l.powerDissipationMw} mW</div><div className="text-[10px] text-slate-500">Resistor power</div></div>
        </div>
        <NoteList items={sortWarnings(l.warnings)} />
      </Card>
    </div>
  );
}
