import { useState } from "react";
import { Activity } from "lucide-react";
import { useProjectStore } from "@/store/useProjectStore";
import { Badge, Button, Card, Select } from "@/components/ui";
import {
  MECH_RISK_STATUSES,
  MECH_RISK_STATUS_LABEL,
  SEVERITY_TONE,
  type MechRiskStatus,
} from "@/lib/mechanical";

export function MechanicalRiskPanel() {
  const risks = useProjectStore((s) => s.mechanicalRisks);
  const update = useProjectStore((s) => s.updateMechanicalRisk);
  const createFmea = useProjectStore((s) => s.createFmeaFromMechanicalRisk);
  const [msg, setMsg] = useState("");

  return (
    <div className="space-y-3">
      <p className="text-xs text-slate-500">Mechanical failure modes that affect sensor accuracy, moisture protection, RF and serviceability. Turn any into a tracked FMEA item.</p>
      {msg && <p className="text-xs text-greenhouse-700">{msg}</p>}
      <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
        {risks.map((r) => (
          <Card key={r.id} className="p-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="text-sm font-semibold text-slate-800">{r.title}</div>
                <p className="mt-0.5 text-xs text-slate-500">{r.description}</p>
              </div>
              <Badge tone={SEVERITY_TONE[r.severity]}>{r.severity}</Badge>
            </div>
            <div className="mt-2 space-y-1 text-[11px] text-slate-600">
              <div><span className="font-medium text-slate-500">Mitigation:</span> {r.mitigation || "—"}</div>
              <div><span className="font-medium text-slate-500">Test:</span> {r.testMethod || "—"}</div>
              {r.relatedFmeaItemIds.length > 0 && <div><span className="font-medium text-slate-500">FMEA:</span> {r.relatedFmeaItemIds.join(", ")}</div>}
            </div>
            <div className="mt-2 flex items-center gap-2">
              <div className="w-36"><Select value={r.status} onChange={(v) => update(r.id, { status: v as MechRiskStatus })} options={MECH_RISK_STATUSES.map((s) => ({ value: s, label: MECH_RISK_STATUS_LABEL[s] }))} /></div>
              <Button onClick={() => { createFmea(r.id); setMsg(`Created an FMEA item from "${r.title}".`); }}><Activity size={12} /> Create FMEA</Button>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
