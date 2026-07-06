import { useState } from "react";
import { Plus, Activity, Trash2 } from "lucide-react";
import { useProjectStore } from "@/store/useProjectStore";
import { Badge, Button, Card, Select, TextArea } from "@/components/ui";
import {
  RISK_STATUSES,
  RISK_STATUS_LABEL,
  RISK_STATUS_TONE,
  SEVERITY_LABEL,
  SEVERITY_TONE,
  COMPLIANCE_SEVERITIES,
  areaById,
  type ComplianceSeverity,
  type RiskStatus,
} from "@/lib/compliance";

export function ComplianceRiskPanel() {
  const areas = useProjectStore((s) => s.complianceAreas);
  const risks = useProjectStore((s) => s.complianceRisks);
  const addRisk = useProjectStore((s) => s.addComplianceRisk);
  const updateRisk = useProjectStore((s) => s.updateComplianceRisk);
  const removeRisk = useProjectStore((s) => s.removeComplianceRisk);
  const createFmea = useProjectStore((s) => s.createFmeaFromComplianceRisk);
  const [msg, setMsg] = useState("");

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-xs text-slate-500">Compliance-related risks with mitigations and advisor questions. Route open critical/high risks to qualified advisors.</p>
        <Button variant="primary" onClick={() => addRisk()}><Plus size={13} /> Add risk</Button>
      </div>
      {msg && <p className="text-xs text-greenhouse-700">{msg}</p>}

      {risks.length === 0 && <p className="rounded-lg border border-greenhouse-100 bg-greenhouse-50 px-3 py-6 text-center text-sm text-slate-500">No compliance risks logged.</p>}

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {risks.map((r) => (
          <Card key={r.id} className={`p-3 ${r.severity === "critical" ? "border-l-4 border-l-red-500" : r.severity === "high" ? "border-l-4 border-l-orange-400" : ""}`}>
            <div className="flex items-start justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge tone={SEVERITY_TONE[r.severity]}>{SEVERITY_LABEL[r.severity]}</Badge>
                <Badge tone={RISK_STATUS_TONE[r.status]}>{RISK_STATUS_LABEL[r.status]}</Badge>
              </div>
              <Button variant="danger" onClick={() => removeRisk(r.id)} title="Remove"><Trash2 size={12} /></Button>
            </div>
            <div className="mt-1 text-sm font-semibold text-slate-800">{r.title}</div>
            <div className="text-xs text-slate-600">{r.description}</div>
            {r.relatedAreaIds.length > 0 && (
              <div className="mt-1 text-[10px] text-slate-400">Areas: {r.relatedAreaIds.map((id) => areaById(areas, id)?.name ?? id).join(", ")}</div>
            )}
            {r.mitigation && <div className="mt-1 text-[11px] text-slate-500"><span className="font-medium text-slate-600">Mitigation:</span> {r.mitigation}</div>}
            {r.advisorQuestion && <div className="mt-1 text-[11px] text-violet-700"><span className="font-medium">Advisor Q:</span> {r.advisorQuestion}</div>}
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <div className="w-32">
                <Select value={r.severity} onChange={(v) => updateRisk(r.id, { severity: v as ComplianceSeverity })} options={COMPLIANCE_SEVERITIES.map((x) => ({ value: x, label: SEVERITY_LABEL[x] }))} />
              </div>
              <div className="w-36">
                <Select value={r.status} onChange={(v) => updateRisk(r.id, { status: v as RiskStatus })} options={RISK_STATUSES.map((x) => ({ value: x, label: RISK_STATUS_LABEL[x] }))} />
              </div>
              <Button onClick={() => { createFmea(r.id); setMsg(`Created an FMEA failure mode from "${r.title}".`); }}><Activity size={12} /> Create FMEA</Button>
            </div>
            <label className="mt-2 block">
              <span className="mb-0.5 block text-[10px] text-slate-400">Mitigation</span>
              <TextArea rows={2} value={r.mitigation} onChange={(e) => updateRisk(r.id, { mitigation: e.target.value })} />
            </label>
          </Card>
        ))}
      </div>
    </div>
  );
}
