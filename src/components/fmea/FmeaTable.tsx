import { Badge, Th } from "@/components/ui";
import { rpnCellClass } from "@/lib/fmea";
import {
  CRITICALITY_LABEL,
  CRITICALITY_TONE,
  FMEA_DUE_STAGE_LABEL,
  MITIGATION_STATUS_LABEL,
  MITIGATION_STATUS_TONE,
  SUBSYSTEM_LABEL,
  type FmeaItem,
} from "@/lib/fmea";

export function FmeaTable({ items, onSelect, selectedId }: { items: FmeaItem[]; onSelect: (id: string) => void; selectedId: string | null }) {
  if (items.length === 0) {
    return <p className="rounded-lg border border-greenhouse-100 bg-greenhouse-50 px-3 py-6 text-center text-sm text-slate-500">No FMEA items match the current filters.</p>;
  }
  return (
    <div className="overflow-x-auto rounded-xl border border-greenhouse-100 bg-white">
      <table className="w-full min-w-[1100px] border-collapse text-sm">
        <thead>
          <tr className="border-b border-greenhouse-100">
            <Th>Code</Th>
            <Th>Subsystem</Th>
            <Th>Failure mode</Th>
            <Th>Effect</Th>
            <Th>S</Th>
            <Th>O</Th>
            <Th>D</Th>
            <Th>RPN</Th>
            <Th>Criticality</Th>
            <Th>Mitigation</Th>
            <Th>Tests</Th>
            <Th>Due</Th>
          </tr>
        </thead>
        <tbody>
          {items.map((i) => (
            <tr key={i.id} onClick={() => onSelect(i.id)} className={`cursor-pointer border-b border-greenhouse-50 transition-colors hover:bg-greenhouse-50 ${selectedId === i.id ? "bg-greenhouse-50" : ""}`}>
              <td className="whitespace-nowrap py-2 pl-3 pr-3 font-mono text-[11px] text-slate-500">{i.fmeaCode}</td>
              <td className="whitespace-nowrap py-2 pr-3 text-xs text-slate-500">{SUBSYSTEM_LABEL[i.subsystem]}</td>
              <td className="max-w-[240px] truncate py-2 pr-3 text-slate-700" title={i.failureMode}>{i.failureMode}</td>
              <td className="max-w-[220px] truncate py-2 pr-3 text-xs text-slate-500" title={i.effect}>{i.effect}</td>
              <td className="py-2 pr-2 text-center text-xs text-slate-600">{i.severity}</td>
              <td className="py-2 pr-2 text-center text-xs text-slate-600">{i.occurrence}</td>
              <td className="py-2 pr-2 text-center text-xs text-slate-600">{i.detection}</td>
              <td className="py-2 pr-3 text-center"><span className={`inline-block min-w-[34px] rounded px-1.5 py-0.5 text-center text-[11px] font-bold ${rpnCellClass(i.rpn)}`}>{i.rpn}</span></td>
              <td className="py-2 pr-3"><Badge tone={CRITICALITY_TONE[i.criticality]}>{CRITICALITY_LABEL[i.criticality]}</Badge></td>
              <td className="py-2 pr-3"><Badge tone={MITIGATION_STATUS_TONE[i.mitigationStatus]}>{MITIGATION_STATUS_LABEL[i.mitigationStatus]}</Badge></td>
              <td className="py-2 pr-3 text-center text-xs">{i.linkedTestCaseIds.length ? <span className="font-semibold text-greenhouse-700">{i.linkedTestCaseIds.length}</span> : <span className="text-red-400">0</span>}</td>
              <td className="whitespace-nowrap py-2 pr-3 text-[11px] text-slate-500">{FMEA_DUE_STAGE_LABEL[i.dueStage]}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
