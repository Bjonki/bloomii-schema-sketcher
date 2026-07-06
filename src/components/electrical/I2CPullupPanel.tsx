import { useProjectStore } from "@/store/useProjectStore";
import { Card, NoteList, NumField, Select } from "@/components/ui";
import { SPEED_MODES, SPEED_MODE_LABEL, computeI2c, sortWarnings, type SpeedMode } from "@/lib/electrical";

export function I2CPullupPanel() {
  const input = useProjectStore((s) => s.i2cInput);
  const update = useProjectStore((s) => s.updateI2cInput);
  const i = computeI2c(input);

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <Card className="space-y-3 p-4">
        <h3 className="text-sm font-semibold text-greenhouse-800">Inputs</h3>
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-600">Speed mode</span>
          <Select value={input.speedMode} onChange={(v) => update({ speedMode: v as SpeedMode })} options={SPEED_MODES.map((s) => ({ value: s, label: SPEED_MODE_LABEL[s] }))} />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <NumField label="Bus voltage" unit="V" value={input.busVoltage} onChange={(v) => update({ busVoltage: v })} />
          <NumField label="Pull-up resistor" unit="Ω" value={input.pullupOhms} onChange={(v) => update({ pullupOhms: v })} />
          <NumField label="Bus capacitance" unit="pF" value={input.busCapacitancePf} onChange={(v) => update({ busCapacitancePf: v })} hint="Estimate: ~10 pF/device + trace capacitance." />
          <NumField label="Devices on bus" value={input.devicesCount} onChange={(v) => update({ devicesCount: v })} />
        </div>
      </Card>

      <Card className="space-y-3 p-4">
        <h3 className="text-sm font-semibold text-greenhouse-800">Estimate</h3>
        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded-lg bg-greenhouse-50 p-2"><div className="text-lg font-bold text-slate-800">{i.estimatedRiseTimeNs}</div><div className="text-[10px] text-slate-500">Rise (ns)</div></div>
          <div className="rounded-lg bg-greenhouse-50 p-2"><div className="text-lg font-bold text-slate-800">{i.maxRiseTimeNs}</div><div className="text-[10px] text-slate-500">Limit (ns)</div></div>
          <div className="rounded-lg bg-greenhouse-50 p-2"><div className="text-lg font-bold text-slate-800">{i.minPullupOhms}</div><div className="text-[10px] text-slate-500">Min R (Ω)</div></div>
        </div>
        <NoteList items={sortWarnings(i.warnings)} />
      </Card>
    </div>
  );
}
