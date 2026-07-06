import { useState } from "react";
import { useProjectStore } from "@/store/useProjectStore";
import { Badge, Card, Field, NumField, TextArea } from "@/components/ui";
import { QUALITY_FLAG_LABEL, evaluatePlausibility, type PlausibilityRange } from "@/lib/sensorQuality";

function FlagBadge({ range, value }: { range: PlausibilityRange; value: number }) {
  const flag = evaluatePlausibility(range, value);
  const tone = flag === "ok" ? "green" : flag === "low_confidence" ? "amber" : "red";
  return <Badge tone={tone}>{QUALITY_FLAG_LABEL[flag]}</Badge>;
}

function RangeCard({ range, onUpdate }: { range: PlausibilityRange; onUpdate: (patch: Partial<PlausibilityRange>) => void }) {
  const [testValue, setTestValue] = useState<number>((range.warnLow + range.warnHigh) / 2);
  return (
    <Card className="space-y-3 p-4">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-greenhouse-800">{range.signal}</h3>
        <span className="text-[11px] text-slate-400">{range.unit}</span>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <NumField label="Min plausible" value={range.minPlausible} onChange={(v) => onUpdate({ minPlausible: v })} />
        <NumField label="Max plausible" value={range.maxPlausible} onChange={(v) => onUpdate({ maxPlausible: v })} />
        <NumField label="Warn low" value={range.warnLow} onChange={(v) => onUpdate({ warnLow: v })} />
        <NumField label="Warn high" value={range.warnHigh} onChange={(v) => onUpdate({ warnHigh: v })} />
        <NumField label="Max rate / min" value={range.maxRateOfChangePerMin} onChange={(v) => onUpdate({ maxRateOfChangePerMin: v })} />
      </div>
      <Field label="Missing-data behavior"><TextArea rows={2} value={range.missingDataBehavior} onChange={(e) => onUpdate({ missingDataBehavior: e.target.value })} /></Field>
      <Field label="Fallback behavior"><TextArea rows={2} value={range.fallbackBehavior} onChange={(e) => onUpdate({ fallbackBehavior: e.target.value })} /></Field>
      <div className="flex items-center gap-2 rounded-lg bg-greenhouse-50 px-2.5 py-2">
        <span className="text-xs text-slate-500">Test a value:</span>
        <input type="number" value={testValue} onChange={(e) => setTestValue(parseFloat(e.target.value) || 0)} className="w-24 rounded-lg border border-greenhouse-100 px-2 py-1 text-sm" />
        <FlagBadge range={range} value={testValue} />
      </div>
    </Card>
  );
}

export function SensorPlausibilityPanel() {
  const ranges = useProjectStore((s) => s.plausibilityRanges);
  const update = useProjectStore((s) => s.updatePlausibilityRange);
  return (
    <div className="space-y-3">
      <p className="text-xs text-slate-500">Broad acceptable ranges, warning thresholds and missing/fallback behavior. These are conservative review estimates — validate by testing, avoid false precision.</p>
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        {ranges.map((r) => <RangeCard key={r.id} range={r} onUpdate={(patch) => update(r.id, patch)} />)}
      </div>
    </div>
  );
}
