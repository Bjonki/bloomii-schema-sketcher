import { Plus, Trash2 } from "lucide-react";
import { useProjectStore } from "@/store/useProjectStore";
import { Badge, Button, TextInput, Th } from "@/components/ui";
import {
  CONFIDENCES,
  CONFIDENCE_LABEL,
  CONFIDENCE_TONE,
  SOURCES,
  SOURCE_LABEL,
  type Confidence,
  type Source,
} from "@/lib/electrical";

export function ElectricalAssumptionsPanel() {
  const assumptions = useProjectStore((s) => s.electricalAssumptions);
  const update = useProjectStore((s) => s.updateElectricalAssumption);
  const add = useProjectStore((s) => s.addElectricalAssumption);
  const remove = useProjectStore((s) => s.removeElectricalAssumption);

  return (
    <div className="space-y-3">
      <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
        Every value is an <strong>assumption</strong> until marked datasheet / expert / measured. Track the source and confidence so the whole budget's trustworthiness is visible.
      </p>
      <div className="overflow-x-auto rounded-xl border border-greenhouse-100 bg-white">
        <table className="w-full min-w-[860px] border-collapse text-sm">
          <thead>
            <tr className="border-b border-greenhouse-100">
              <Th>Name</Th>
              <Th>Value</Th>
              <Th>Unit</Th>
              <Th>Source</Th>
              <Th>Confidence</Th>
              <Th>Notes</Th>
              <Th></Th>
            </tr>
          </thead>
          <tbody>
            {assumptions.map((a) => (
              <tr key={a.id} className="border-b border-greenhouse-50">
                <td className="py-1.5 pl-3 pr-2"><TextInput value={a.name} onChange={(e) => update(a.id, { name: e.target.value })} className="min-w-[170px]" /></td>
                <td className="py-1.5 pr-2"><TextInput type="number" value={a.value} onChange={(e) => update(a.id, { value: parseFloat(e.target.value) || 0 })} className="w-24" /></td>
                <td className="py-1.5 pr-2"><TextInput value={a.unit} onChange={(e) => update(a.id, { unit: e.target.value })} className="w-16" /></td>
                <td className="py-1.5 pr-2">
                  <select value={a.source} onChange={(e) => update(a.id, { source: e.target.value as Source })} className="rounded-lg border border-greenhouse-100 px-1.5 py-1 text-xs">
                    {SOURCES.map((s) => <option key={s} value={s}>{SOURCE_LABEL[s]}</option>)}
                  </select>
                </td>
                <td className="py-1.5 pr-2">
                  <div className="flex items-center gap-1.5">
                    <select value={a.confidence} onChange={(e) => update(a.id, { confidence: e.target.value as Confidence })} className="rounded-lg border border-greenhouse-100 px-1.5 py-1 text-xs">
                      {CONFIDENCES.map((c) => <option key={c} value={c}>{CONFIDENCE_LABEL[c]}</option>)}
                    </select>
                    <Badge tone={CONFIDENCE_TONE[a.confidence]}>{a.confidence[0].toUpperCase()}</Badge>
                  </div>
                </td>
                <td className="py-1.5 pr-2"><TextInput value={a.notes} onChange={(e) => update(a.id, { notes: e.target.value })} className="min-w-[200px]" /></td>
                <td className="py-1.5 pr-3 text-right"><button onClick={() => remove(a.id)} className="text-slate-300 hover:text-red-500"><Trash2 size={14} /></button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Button onClick={add}><Plus size={13} /> Add assumption</Button>
    </div>
  );
}
