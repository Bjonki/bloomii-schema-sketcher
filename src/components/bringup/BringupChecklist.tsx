import { useState } from "react";
import { AlertTriangle } from "lucide-react";
import { useProjectStore } from "@/store/useProjectStore";
import { Badge, Button, Select, TextInput } from "@/components/ui";
import {
  CHECKLIST_CATEGORIES,
  CHECKLIST_CATEGORY_LABEL,
  CHECKLIST_RESULTS,
  CHECKLIST_RESULT_LABEL,
  CHECKLIST_RESULT_TONE,
  RUN_RESULT_LABEL,
  RUN_RESULT_TONE,
  type ChecklistResult,
} from "@/lib/bringup";

export function BringupChecklist() {
  const checklist = useProjectStore((s) => s.bringupChecklist);
  const runs = useProjectStore((s) => s.bringupRuns);
  const devices = useProjectStore((s) => s.prototypeDevices);
  const currentRunId = useProjectStore((s) => s.currentBringupRunId);
  const setChecklistResult = useProjectStore((s) => s.setChecklistResult);
  const createIssueFromChecklist = useProjectStore((s) => s.createIssueFromChecklist);
  const [msg, setMsg] = useState("");

  const run = runs.find((r) => r.id === currentRunId);
  if (!run) {
    return <p className="rounded-lg border border-greenhouse-100 bg-greenhouse-50 px-3 py-6 text-center text-sm text-slate-500">No active run. Open a device and create a bring-up run to start the checklist.</p>;
  }
  const device = devices.find((d) => d.id === run.deviceId);
  const resultOf = (itemId: string) => run.checklistItemResults.find((x) => x.checklistItemId === itemId);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-greenhouse-100 bg-white px-3 py-2">
        <span className="font-mono text-xs text-slate-500">{run.runCode}</span>
        <span className="text-sm font-medium text-slate-700">{device?.deviceId ?? run.deviceId}</span>
        <Badge tone={RUN_RESULT_TONE[run.overallResult]}>{RUN_RESULT_LABEL[run.overallResult]}</Badge>
        {msg && <span className="text-xs text-greenhouse-700">{msg}</span>}
      </div>

      {CHECKLIST_CATEGORIES.map((cat) => {
        const items = checklist.filter((c) => c.category === cat);
        if (items.length === 0) return null;
        return (
          <div key={cat}>
            <h3 className="mb-1.5 text-sm font-semibold text-greenhouse-800">{CHECKLIST_CATEGORY_LABEL[cat]}</h3>
            <div className="space-y-1.5">
              {items.map((it) => {
                const res = resultOf(it.id);
                const result = res?.result ?? "not_tested";
                return (
                  <div key={it.id} className="rounded-lg border border-greenhouse-100 bg-white p-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-[11px] text-slate-400">{it.code}</span>
                          {it.priority === "must" && <span className="text-[9px] font-semibold uppercase text-red-500">must</span>}
                        </div>
                        <div className="text-sm font-medium text-slate-800">{it.title}</div>
                        {it.instructions && <div className="text-[11px] text-slate-500">{it.instructions}</div>}
                      </div>
                      <div className="w-28 shrink-0">
                        <Select value={result} onChange={(v) => setChecklistResult(run.id, it.id, { result: v as ChecklistResult })} options={CHECKLIST_RESULTS.map((r) => ({ value: r, label: CHECKLIST_RESULT_LABEL[r] }))} />
                        <div className="mt-0.5 text-right"><Badge tone={CHECKLIST_RESULT_TONE[result]}>{CHECKLIST_RESULT_LABEL[result]}</Badge></div>
                      </div>
                    </div>
                    {(it.measurementFields.length > 0 || result === "fail") && (
                      <div className="mt-2 flex flex-wrap items-end gap-2">
                        {it.measurementFields.map((f) => (
                          <label key={f} className="block">
                            <span className="mb-0.5 block text-[10px] text-slate-400">{f}</span>
                            <TextInput value={res?.measuredValues[f] ?? ""} onChange={(e) => setChecklistResult(run.id, it.id, { measuredValues: { ...(res?.measuredValues ?? {}), [f]: e.target.value } })} className="w-28" />
                          </label>
                        ))}
                        <label className="block flex-1">
                          <span className="mb-0.5 block text-[10px] text-slate-400">Notes</span>
                          <TextInput value={res?.notes ?? ""} onChange={(e) => setChecklistResult(run.id, it.id, { notes: e.target.value })} />
                        </label>
                        {result === "fail" && (
                          <Button variant="danger" onClick={() => { createIssueFromChecklist(run.id, it.id); setMsg(`Created an issue from ${it.code}.`); }}><AlertTriangle size={12} /> Create issue</Button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}
