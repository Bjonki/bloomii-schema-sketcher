import { FileText } from "lucide-react";
import { useProjectStore } from "@/store/useProjectStore";
import { Card } from "@/components/ui";
import { AREA_STATUS_LABEL } from "@/lib/compliance";

const CORE_DOCS: { label: string; when: string }[] = [
  { label: "Schematic (reviewed)", when: "now" },
  { label: "PCB design files (Gerbers, fab/assembly notes)", when: "pilot" },
  { label: "BOM with per-line RoHS status", when: "now" },
  { label: "Radio module datasheet + certification documents", when: "now" },
  { label: "Antenna / layout integration notes", when: "pilot" },
  { label: "Enclosure material selection + UV/heat rationale", when: "pilot" },
  { label: "Power rating / power input specification", when: "pilot" },
  { label: "User manual warnings and limitations", when: "pilot" },
  { label: "Label content (pilot + commercial)", when: "pilot" },
  { label: "Test reports (EMC, radio, ingress)", when: "later" },
  { label: "Declaration documents (e.g. EU DoC)", when: "later" },
];

const WHEN_STYLE: Record<string, string> = {
  now: "bg-amber-100 text-amber-800",
  pilot: "bg-sky-100 text-sky-800",
  later: "bg-slate-100 text-slate-500",
};

export function DocumentationChecklist() {
  const areas = useProjectStore((s) => s.complianceAreas);

  return (
    <div className="space-y-4">
      <p className="text-xs text-slate-500">Documentation and evidence to gather from prototype toward commercial readiness. Checkboxes are for tracking only — they do not represent conformity.</p>

      <Card className="p-3">
        <div className="mb-2 flex items-center gap-1.5">
          <FileText size={15} className="text-greenhouse-600" />
          <h3 className="text-sm font-semibold text-slate-800">Core engineering artifacts</h3>
        </div>
        <ul className="space-y-1">
          {CORE_DOCS.map((d) => (
            <li key={d.label} className="flex items-center justify-between gap-2 text-xs text-slate-600">
              <span className="flex items-center gap-2"><input type="checkbox" className="accent-greenhouse-600" /> {d.label}</span>
              <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-medium ${WHEN_STYLE[d.when]}`}>{d.when}</span>
            </li>
          ))}
        </ul>
      </Card>

      <div>
        <h3 className="mb-2 text-sm font-semibold text-greenhouse-800">Evidence by compliance area</h3>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {areas.filter((a) => a.requiredEvidence.length > 0).map((a) => (
            <Card key={a.id} className="p-3">
              <div className="mb-1 flex items-center justify-between">
                <span className="text-sm font-medium text-slate-800">{a.name}</span>
                <span className="text-[10px] text-slate-400">{AREA_STATUS_LABEL[a.status]}</span>
              </div>
              <ul className="space-y-0.5">
                {a.requiredEvidence.map((e, i) => (
                  <li key={i} className="flex items-center gap-2 text-xs text-slate-600"><input type="checkbox" className="accent-greenhouse-600" /> {e}</li>
                ))}
              </ul>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
}
