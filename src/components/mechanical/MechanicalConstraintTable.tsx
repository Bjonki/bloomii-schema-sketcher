import { useState } from "react";
import { Ruler, FlaskConical, Trash2, Plus } from "lucide-react";
import { useProjectStore } from "@/store/useProjectStore";
import { Badge, Button, Select, Th } from "@/components/ui";
import {
  MECHANICAL_CATEGORIES,
  MECHANICAL_CATEGORY_LABEL,
  MECHANICAL_STATUSES,
  MECHANICAL_STATUS_LABEL,
  PRIORITY_TONE,
  SEVERITY_TONE,
  STATUS_TONE,
  sortConstraints,
  type MechanicalCategory,
  type MechanicalConstraint,
  type MechanicalStatus,
} from "@/lib/mechanical";

export function MechanicalConstraintTable() {
  const constraints = useProjectStore((s) => s.mechanicalConstraints);
  const update = useProjectStore((s) => s.updateMechanicalConstraint);
  const remove = useProjectStore((s) => s.removeMechanicalConstraint);
  const add = useProjectStore((s) => s.addMechanicalConstraint);
  const createPcb = useProjectStore((s) => s.createPcbFromMechanical);
  const createTest = useProjectStore((s) => s.createTestFromMechanical);

  const [category, setCategory] = useState<MechanicalCategory | "all">("all");
  const [status, setStatus] = useState<MechanicalStatus | "all">("all");
  const [mustOnly, setMustOnly] = useState(false);
  const [msg, setMsg] = useState("");

  const filtered = sortConstraints(constraints).filter((c) => {
    if (category !== "all" && c.category !== category) return false;
    if (status !== "all" && c.status !== status) return false;
    if (mustOnly && c.priority !== "must") return false;
    return true;
  });

  const links = (c: MechanicalConstraint) => c.relatedPcbConstraintIds.length + c.relatedFmeaItemIds.length + c.relatedTestCaseIds.length;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="w-48"><Select value={category} onChange={(v) => setCategory(v as MechanicalCategory | "all")} options={[{ value: "all", label: "All categories" }, ...MECHANICAL_CATEGORIES.map((c) => ({ value: c, label: MECHANICAL_CATEGORY_LABEL[c] }))]} /></div>
        <div className="w-44"><Select value={status} onChange={(v) => setStatus(v as MechanicalStatus | "all")} options={[{ value: "all", label: "All statuses" }, ...MECHANICAL_STATUSES.map((s) => ({ value: s, label: MECHANICAL_STATUS_LABEL[s] }))]} /></div>
        <button onClick={() => setMustOnly((v) => !v)} className={`rounded-full border px-2.5 py-1 text-xs font-medium ${mustOnly ? "border-greenhouse-500 bg-greenhouse-500 text-white" : "border-greenhouse-100 bg-white text-slate-600 hover:bg-greenhouse-50"}`}>Must only</button>
        <Badge tone="slate">{filtered.length} shown</Badge>
        <Button onClick={add}><Plus size={13} /> Add constraint</Button>
      </div>

      <div className="overflow-x-auto rounded-xl border border-greenhouse-100 bg-white">
        <table className="w-full min-w-[900px] border-collapse text-sm">
          <thead>
            <tr className="border-b border-greenhouse-100">
              <Th>Title</Th>
              <Th>Category</Th>
              <Th>Pri</Th>
              <Th>Sev</Th>
              <Th>Status</Th>
              <Th>Links</Th>
              <Th>Actions</Th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((c) => (
              <tr key={c.id} className="border-b border-greenhouse-50 align-top">
                <td className="max-w-[260px] py-2 pl-3 pr-3">
                  <div className="font-medium text-slate-800">{c.title}</div>
                  <div className="text-[11px] text-slate-500">{c.description}</div>
                </td>
                <td className="whitespace-nowrap py-2 pr-3 text-xs text-slate-500">{MECHANICAL_CATEGORY_LABEL[c.category]}</td>
                <td className="py-2 pr-3"><Badge tone={PRIORITY_TONE[c.priority]}>{c.priority}</Badge></td>
                <td className="py-2 pr-3"><Badge tone={SEVERITY_TONE[c.severity]}>{c.severity}</Badge></td>
                <td className="py-2 pr-3">
                  <select value={c.status} onChange={(e) => update(c.id, { status: e.target.value as MechanicalStatus })} className="rounded-lg border border-greenhouse-100 px-1.5 py-1 text-xs">
                    {MECHANICAL_STATUSES.map((s) => <option key={s} value={s}>{MECHANICAL_STATUS_LABEL[s]}</option>)}
                  </select>
                  <div className="mt-0.5"><Badge tone={STATUS_TONE[c.status]}>{MECHANICAL_STATUS_LABEL[c.status]}</Badge></div>
                </td>
                <td className="py-2 pr-3 text-center text-xs text-slate-600">{links(c)}</td>
                <td className="py-2 pr-3">
                  <div className="flex flex-wrap gap-1">
                    <Button onClick={() => { createPcb(c.id); setMsg(`Created a PCB constraint from "${c.title}".`); }}><Ruler size={12} /> PCB</Button>
                    <Button onClick={() => { createTest(c.id); setMsg(`Created an enclosure test from "${c.title}".`); }}><FlaskConical size={12} /> Test</Button>
                    <button onClick={() => remove(c.id)} className="text-slate-300 hover:text-red-500"><Trash2 size={14} /></button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {msg && <p className="text-xs text-greenhouse-700">{msg}</p>}
    </div>
  );
}
