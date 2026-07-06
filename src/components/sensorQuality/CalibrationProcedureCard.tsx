import { useState } from "react";
import { FlaskConical, ChevronDown, ChevronRight } from "lucide-react";
import { Badge, Button, Card } from "@/components/ui";
import {
  CAL_STAGE_LABEL,
  SENSOR_TYPE_LABEL,
  type SensorCalibrationProcedure,
} from "@/lib/sensorQuality";

export function CalibrationProcedureCard({ procedure, onCreateTest }: { procedure: SensorCalibrationProcedure; onCreateTest: () => void }) {
  const [open, setOpen] = useState(false);
  const p = procedure;
  return (
    <Card className="p-3">
      <button onClick={() => setOpen((v) => !v)} className="flex w-full items-start justify-between gap-2 text-left">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 font-mono text-[11px] text-slate-400">
            {open ? <ChevronDown size={12} /> : <ChevronRight size={12} />} {p.code}
          </div>
          <div className="text-sm font-semibold text-slate-800">{p.title}</div>
          <div className="mt-0.5 text-xs text-slate-500">{p.purpose}</div>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          <Badge tone="blue">{CAL_STAGE_LABEL[p.stage]}</Badge>
          <span className="text-[10px] text-slate-400">{SENSOR_TYPE_LABEL[p.sensorType]}</span>
        </div>
      </button>

      {open && (
        <div className="mt-2 space-y-2 border-t border-greenhouse-100 pt-2 text-xs text-slate-600">
          {p.equipment.length > 0 && <div><span className="font-medium text-slate-500">Equipment:</span> {p.equipment.join("; ")}</div>}
          {p.setup && <div><span className="font-medium text-slate-500">Setup:</span> {p.setup}</div>}
          {p.steps.length > 0 && (
            <div>
              <span className="font-medium text-slate-500">Steps:</span>
              <ol className="mt-0.5 list-decimal space-y-0.5 pl-5">{p.steps.map((s, i) => <li key={i}>{s}</li>)}</ol>
            </div>
          )}
          {p.dataToRecord.length > 0 && <div><span className="font-medium text-slate-500">Record:</span> {p.dataToRecord.join(", ")}</div>}
          <div className="rounded bg-greenhouse-50 px-2 py-1"><span className="font-medium text-greenhouse-700">Pass:</span> {p.passCriteria}</div>
          <div className="rounded bg-amber-50 px-2 py-1"><span className="font-medium text-amber-700">Fail:</span> {p.failCriteria}</div>
          <div><span className="font-medium text-slate-500">Frequency:</span> {p.frequency}</div>
          {p.relatedTestCaseIds.length > 0 && <div><span className="font-medium text-slate-500">Tests:</span> {p.relatedTestCaseIds.join(", ")}</div>}
          {p.relatedFmeaItemIds.length > 0 && <div><span className="font-medium text-slate-500">FMEA:</span> {p.relatedFmeaItemIds.join(", ")}</div>}
        </div>
      )}

      <div className="mt-2">
        <Button onClick={onCreateTest}><FlaskConical size={12} /> Create test case</Button>
      </div>
    </Card>
  );
}
