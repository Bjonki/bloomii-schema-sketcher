import { useState } from "react";
import { Activity, Plus, Trash2 } from "lucide-react";
import { useProjectStore } from "@/store/useProjectStore";
import { Badge, Button, Th } from "@/components/ui";
import {
  RULE_SEVERITIES,
  RULE_STATUSES,
  RULE_STATUS_LABEL,
  RULE_STATUS_TONE,
  RULE_TYPE_LABEL,
  SEVERITY_TONE,
  type RuleSeverity,
  type RuleStatus,
} from "@/lib/sensorQuality";

export function DataQualityRuleTable() {
  const rules = useProjectStore((s) => s.dataQualityRules);
  const update = useProjectStore((s) => s.updateDataQualityRule);
  const remove = useProjectStore((s) => s.removeDataQualityRule);
  const add = useProjectStore((s) => s.addDataQualityRule);
  const createFmea = useProjectStore((s) => s.createFmeaFromDataQualityRule);
  const [msg, setMsg] = useState("");

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-xs text-slate-500">Rules that keep Bloomii from trusting raw readings — edit severity/status, link to telemetry + firmware.</p>
        <Button onClick={add}><Plus size={13} /> Add rule</Button>
      </div>
      {msg && <p className="text-xs text-greenhouse-700">{msg}</p>}
      <div className="overflow-x-auto rounded-xl border border-greenhouse-100 bg-white">
        <table className="w-full min-w-[960px] border-collapse text-sm">
          <thead>
            <tr className="border-b border-greenhouse-100">
              <Th>Code</Th>
              <Th>Signal</Th>
              <Th>Type</Th>
              <Th>Severity</Th>
              <Th>Condition / implications</Th>
              <Th>Status</Th>
              <Th>Actions</Th>
            </tr>
          </thead>
          <tbody>
            {rules.map((r) => (
              <tr key={r.id} className="border-b border-greenhouse-50 align-top">
                <td className="whitespace-nowrap py-2 pl-3 pr-3 font-mono text-[11px] text-slate-500">{r.ruleCode}</td>
                <td className="whitespace-nowrap py-2 pr-3 font-mono text-[11px] text-slate-600">{r.signal}</td>
                <td className="whitespace-nowrap py-2 pr-3 text-xs text-slate-500">{RULE_TYPE_LABEL[r.ruleType]}</td>
                <td className="py-2 pr-3">
                  <select value={r.severity} onChange={(e) => update(r.id, { severity: e.target.value as RuleSeverity })} className="rounded-lg border border-greenhouse-100 px-1.5 py-1 text-xs">
                    {RULE_SEVERITIES.map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                  <div className="mt-0.5"><Badge tone={SEVERITY_TONE[r.severity]}>{r.severity}</Badge></div>
                </td>
                <td className="max-w-[300px] py-2 pr-3 text-xs text-slate-600">
                  <div className="font-medium text-slate-700">{r.title}</div>
                  <div>{r.conditionDescription}</div>
                  <div className="mt-0.5 text-[11px] text-slate-400">FW: {r.firmwareImplication}</div>
                  <div className="text-[11px] text-slate-400">Tlm: {r.telemetryImplication}</div>
                </td>
                <td className="py-2 pr-3">
                  <select value={r.status} onChange={(e) => update(r.id, { status: e.target.value as RuleStatus })} className="rounded-lg border border-greenhouse-100 px-1.5 py-1 text-xs">
                    {RULE_STATUSES.map((s) => <option key={s} value={s}>{RULE_STATUS_LABEL[s]}</option>)}
                  </select>
                  <div className="mt-0.5"><Badge tone={RULE_STATUS_TONE[r.status]}>{RULE_STATUS_LABEL[r.status]}</Badge></div>
                </td>
                <td className="py-2 pr-3">
                  <div className="flex flex-wrap gap-1">
                    <Button onClick={() => { createFmea(r.id); setMsg(`Created an FMEA item from ${r.ruleCode}.`); }}><Activity size={12} /> FMEA</Button>
                    <button onClick={() => remove(r.id)} className="text-slate-300 hover:text-red-500"><Trash2 size={14} /></button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
