import { useState } from "react";
import { Activity } from "lucide-react";
import { useProjectStore } from "@/store/useProjectStore";
import { Badge, Button, Select } from "@/components/ui";
import {
  ISSUE_SEVERITY_TONE,
  ISSUE_STATUSES,
  ISSUE_STATUS_LABEL,
  type BringupIssue,
  type IssueStatus,
} from "@/lib/bringup";

const COLUMNS: { status: IssueStatus; label: string }[] = ISSUE_STATUSES.map((s) => ({ status: s, label: ISSUE_STATUS_LABEL[s] }));

export function BringupIssueBoard() {
  const issues = useProjectStore((s) => s.bringupIssues);
  const devices = useProjectStore((s) => s.prototypeDevices);
  const updateBringupIssue = useProjectStore((s) => s.updateBringupIssue);
  const createFmea = useProjectStore((s) => s.createFmeaFromBringupIssue);
  const [msg, setMsg] = useState("");

  const deviceOf = (id: string) => devices.find((d) => d.id === id)?.deviceId ?? "—";

  const card = (i: BringupIssue) => (
    <div key={i.id} className={`rounded-lg border bg-white p-2 shadow-sm ${i.severity === "critical" ? "border-l-4 border-l-red-500" : i.severity === "high" ? "border-l-4 border-l-orange-400" : "border-greenhouse-100"}`}>
      <div className="flex items-start justify-between gap-1">
        <span className="font-mono text-[10px] text-slate-400">{i.issueCode}</span>
        <Badge tone={ISSUE_SEVERITY_TONE[i.severity]}>{i.severity}</Badge>
      </div>
      <div className="mt-0.5 text-xs font-medium text-slate-800">{i.title}</div>
      <div className="text-[10px] text-slate-400">{deviceOf(i.deviceId)} · {i.category}</div>
      <div className="mt-1.5 flex items-center gap-1">
        <Select value={i.status} onChange={(v) => updateBringupIssue(i.id, { status: v as IssueStatus })} options={ISSUE_STATUSES.map((s) => ({ value: s, label: ISSUE_STATUS_LABEL[s] }))} />
        <Button onClick={() => { createFmea(i.id); setMsg(`FMEA from ${i.issueCode}.`); }}><Activity size={11} /></Button>
      </div>
      {i.linkedFmeaItemIds.length > 0 && <div className="mt-1 text-[10px] text-greenhouse-600">FMEA linked</div>}
    </div>
  );

  if (issues.length === 0) {
    return <p className="rounded-lg border border-greenhouse-100 bg-greenhouse-50 px-3 py-6 text-center text-sm text-slate-500">No bring-up issues. Create one from a failed checklist item.</p>;
  }

  return (
    <div className="space-y-2">
      {msg && <p className="text-xs text-greenhouse-700">{msg}</p>}
      <div className="overflow-x-auto pb-2">
        <div className="flex min-w-max gap-3">
          {COLUMNS.map((col) => {
            const colIssues = issues.filter((i) => i.status === col.status);
            return (
              <div key={col.status} className="w-56 shrink-0">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-600">{col.label}</span>
                  <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-500">{colIssues.length}</span>
                </div>
                <div className="space-y-2">
                  {colIssues.map(card)}
                  {colIssues.length === 0 && <p className="rounded-lg border border-dashed border-greenhouse-100 px-2 py-3 text-center text-[10px] text-slate-300">Empty</p>}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
