import { useMemo, useState } from "react";
import { Box, RotateCcw, Download } from "lucide-react";
import { useProjectStore } from "@/store/useProjectStore";
import { Badge, Button, Card, NoteList, PanelHeader, SectionCard, Th } from "@/components/ui";
import { downloadTextFile, makeFilename } from "@/lib/export";
import {
  MECHANICAL_CATEGORY_LABEL,
  MECHANICAL_DISCLAIMER,
  buildEnclosureZoneSvg,
  computeMechanicalReadiness,
  exportEnclosureTestChecklist,
  exportMechanicalConstraintsCsv,
  exportMechanicalRequirements,
  exportPcbEnclosureInterface,
  sortConstraints,
  summarizeMechanical,
  validateMechanical,
} from "@/lib/mechanical";
import { EnclosureConceptPanel } from "./EnclosureConceptPanel";
import { MechanicalConstraintTable } from "./MechanicalConstraintTable";
import { EnclosureZoneDiagram } from "./EnclosureZoneDiagram";
import { MechanicalRiskPanel } from "./MechanicalRiskPanel";
import { IndustrialDesignerPrompt } from "./IndustrialDesignerPrompt";

type Tab = "concept" | "constraints" | "zone" | "risks" | "interface" | "handoff" | "checklist";
const TABS: { key: Tab; label: string }[] = [
  { key: "concept", label: "Enclosure Concept" },
  { key: "constraints", label: "Mechanical Constraints" },
  { key: "zone", label: "Zone Diagram" },
  { key: "risks", label: "Mechanical Risks" },
  { key: "interface", label: "PCB / Enclosure Interface" },
  { key: "handoff", label: "Industrial Designer Handoff" },
  { key: "checklist", label: "Test Checklist" },
];

function StatCard({ label, value, tone }: { label: string; value: number | string; tone?: string }) {
  return (
    <Card className="p-3">
      <div className="text-[11px] text-slate-500">{label}</div>
      <div className={`mt-0.5 text-lg font-bold ${tone ?? "text-slate-800"}`}>{value}</div>
    </Card>
  );
}

export function MechanicalPage() {
  const project = useProjectStore((s) => s.project);
  const concept = useProjectStore((s) => s.enclosureConcept);
  const constraints = useProjectStore((s) => s.mechanicalConstraints);
  const resetMechanical = useProjectStore((s) => s.resetMechanical);

  const [tab, setTab] = useState<Tab>("concept");
  const [statusMsg, setStatusMsg] = useState("");
  const [checked, setChecked] = useState<Set<string>>(new Set());

  const summary = useMemo(() => summarizeMechanical(constraints), [constraints]);
  const readiness = useMemo(() => computeMechanicalReadiness(concept, constraints, project), [concept, constraints, project]);
  const warnings = useMemo(() => validateMechanical(concept, constraints, project), [concept, constraints, project]);
  const interfaceConstraints = useMemo(() => sortConstraints(constraints).filter((c) => c.relatedPcbConstraintIds.length || c.relatedBlockIds.length), [constraints]);

  const download = (base: string, ext: string, content: string, mime: string) => {
    downloadTextFile(makeFilename(project, base, ext), content, mime);
    setStatusMsg(`Downloaded ${base}.${ext}`);
  };

  const toggleCheck = (id: string) => {
    const next = new Set(checked);
    next.has(id) ? next.delete(id) : next.add(id);
    setChecked(next);
  };

  return (
    <div className="space-y-4">
      <PanelHeader
        title="Enclosure"
        description="Mechanical / enclosure co-design: requirements, constraints, zone concept and an industrial-designer handoff."
        actions={<Button onClick={resetMechanical} variant="amber"><RotateCcw size={14} /> Reset</Button>}
      />

      <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
        <Box size={14} className="mt-0.5 shrink-0" />
        <span>{MECHANICAL_DISCLAIMER}</span>
      </div>

      <div className="grid grid-cols-2 gap-2.5 md:grid-cols-3 xl:grid-cols-6">
        <StatCard label="Constraints" value={summary.total} />
        <StatCard label="Must" value={summary.must} />
        <StatCard label="Critical" value={summary.critical} tone={summary.critical ? "text-red-600" : undefined} />
        <StatCard label="Open" value={summary.open} tone={summary.open ? "text-amber-600" : undefined} />
        <StatCard label="Needs review" value={summary.needsReview} />
        <StatCard label="Readiness" value={readiness.score} tone={readiness.critical ? "text-red-600" : undefined} />
      </div>

      {warnings.length > 0 && (
        <SectionCard title="Validation warnings" description="Missing or over-claimed enclosure plans.">
          <NoteList items={warnings.map((wn) => ({ id: wn.id, severity: wn.severity, message: `${wn.message} → ${wn.recommendation}` }))} />
        </SectionCard>
      )}

      <div className="flex flex-wrap gap-1 border-b border-greenhouse-100">
        {TABS.map((t) => (
          <button key={t.key} onClick={() => setTab(t.key)} className={`border-b-2 px-3 py-2 text-sm font-medium transition-colors ${tab === t.key ? "border-greenhouse-500 text-greenhouse-700" : "border-transparent text-slate-500 hover:text-slate-700"}`}>{t.label}</button>
        ))}
      </div>

      {tab === "concept" && <EnclosureConceptPanel />}
      {tab === "constraints" && <MechanicalConstraintTable />}
      {tab === "zone" && <EnclosureZoneDiagram />}
      {tab === "risks" && <MechanicalRiskPanel />}

      {tab === "interface" && (
        <SectionCard
          title="PCB ↔ Enclosure interface"
          description="Mechanical constraints that drive PCB layout."
          actions={<Button onClick={() => download("pcb_enclosure_interface", "md", exportPcbEnclosureInterface(concept, constraints), "text/markdown")}><Download size={14} /> Export</Button>}
        >
          <div className="overflow-x-auto rounded-xl border border-greenhouse-100 bg-white">
            <table className="w-full min-w-[720px] border-collapse text-sm">
              <thead>
                <tr className="border-b border-greenhouse-100"><Th>Constraint</Th><Th>Category</Th><Th>Priority</Th><Th>PCB constraints</Th><Th>Blocks</Th></tr>
              </thead>
              <tbody>
                {interfaceConstraints.map((c) => (
                  <tr key={c.id} className="border-b border-greenhouse-50">
                    <td className="py-2 pl-3 pr-3 text-slate-700">{c.title}</td>
                    <td className="whitespace-nowrap py-2 pr-3 text-xs text-slate-500">{MECHANICAL_CATEGORY_LABEL[c.category]}</td>
                    <td className="py-2 pr-3"><Badge tone={c.priority === "must" ? "red" : c.priority === "should" ? "amber" : "slate"}>{c.priority}</Badge></td>
                    <td className="py-2 pr-3 font-mono text-[11px] text-slate-500">{c.relatedPcbConstraintIds.join(", ") || "—"}</td>
                    <td className="py-2 pr-3 font-mono text-[11px] text-slate-500">{c.relatedBlockIds.join(", ") || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </SectionCard>
      )}

      {tab === "handoff" && <IndustrialDesignerPrompt />}

      {tab === "checklist" && (
        <SectionCard
          title="Enclosure test checklist"
          description="Verification methods drawn from the mechanical constraints."
          actions={<Button onClick={() => download("enclosure_test_checklist", "md", exportEnclosureTestChecklist(constraints), "text/markdown")}><Download size={14} /> Export</Button>}
        >
          <div className="space-y-2">
            {sortConstraints(constraints).filter((c) => c.verificationMethod.length).map((c) => (
              <div key={c.id} className="rounded-lg border border-greenhouse-100 bg-white p-2.5">
                <div className="text-sm font-medium text-slate-700">{c.title}</div>
                <ul className="mt-1 space-y-0.5">
                  {c.verificationMethod.map((v, idx) => {
                    const id = `${c.id}_${idx}`;
                    return (
                      <li key={id}>
                        <label className="flex items-center gap-2 text-xs text-slate-600">
                          <input type="checkbox" checked={checked.has(id)} onChange={() => toggleCheck(id)} className="accent-greenhouse-500" />
                          <span className={checked.has(id) ? "line-through text-slate-400" : ""}>{v}</span>
                        </label>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        </SectionCard>
      )}

      <SectionCard title="Exports" description="Deterministic mechanical / enclosure artifacts.">
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => download("mechanical_requirements", "md", exportMechanicalRequirements(concept, constraints), "text/markdown")}><Download size={14} /> mechanical_requirements.md</Button>
          <Button onClick={() => download("pcb_enclosure_interface", "md", exportPcbEnclosureInterface(concept, constraints), "text/markdown")}><Download size={14} /> pcb_enclosure_interface.md</Button>
          <Button onClick={() => download("enclosure_test_checklist", "md", exportEnclosureTestChecklist(constraints), "text/markdown")}><Download size={14} /> enclosure_test_checklist.md</Button>
          <Button onClick={() => download("mechanical_constraints", "csv", exportMechanicalConstraintsCsv(constraints), "text/csv")}><Download size={14} /> mechanical_constraints.csv</Button>
          <Button onClick={() => download("enclosure_zone_diagram", "svg", buildEnclosureZoneSvg(concept), "image/svg+xml")}><Download size={14} /> enclosure_zone_diagram.svg</Button>
        </div>
        {statusMsg && <p className="mt-2 text-xs text-greenhouse-700">{statusMsg}</p>}
      </SectionCard>
    </div>
  );
}
