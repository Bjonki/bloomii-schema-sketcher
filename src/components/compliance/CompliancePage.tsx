import { useMemo, useState } from "react";
import { ShieldAlert, RotateCcw, Download } from "lucide-react";
import { useProjectStore } from "@/store/useProjectStore";
import { Badge, Button, Card, NoteList, PanelHeader, SectionCard } from "@/components/ui";
import { downloadTextFile, makeFilename } from "@/lib/export";
import {
  AREA_STATUS_LABEL,
  AREA_STATUS_TONE,
  COMPLIANCE_DISCLAIMER,
  REGION_LABEL,
  RELEVANCE_LABEL,
  RELEVANCE_TONE,
  SEVERITY_LABEL,
  SEVERITY_TONE,
  computeComplianceReadiness,
  computeComplianceWarnings,
  deriveComplianceSignals,
  exportComplianceChecklistCsv,
  exportCompliancePrecheckReport,
  exportDocumentationNeeded,
  exportPilotUserWarningNotes,
  exportRegulatoryAdvisorQuestions,
  openRisks,
  summarizeCompliance,
} from "@/lib/compliance";
import { ComplianceChecklist } from "./ComplianceChecklist";
import { ComplianceRiskPanel } from "./ComplianceRiskPanel";
import { RegulatoryQuestionList } from "./RegulatoryQuestionList";
import { DocumentationChecklist } from "./DocumentationChecklist";

type Tab = "overview" | "checklist" | "risks" | "documentation" | "advisors" | "export";
const TABS: { key: Tab; label: string }[] = [
  { key: "overview", label: "Compliance Overview" },
  { key: "checklist", label: "Checklist" },
  { key: "risks", label: "Risks" },
  { key: "documentation", label: "Documentation" },
  { key: "advisors", label: "Advisor Questions" },
  { key: "export", label: "Export" },
];

function StatCard({ label, value, tone }: { label: string; value: number | string; tone?: string }) {
  return (
    <Card className="p-3">
      <div className="text-[11px] text-slate-500">{label}</div>
      <div className={`mt-0.5 text-lg font-bold ${tone ?? "text-slate-800"}`}>{value}</div>
    </Card>
  );
}

export function CompliancePage() {
  const project = useProjectStore((s) => s.project);
  const enclosureConcept = useProjectStore((s) => s.enclosureConcept);
  const areas = useProjectStore((s) => s.complianceAreas);
  const checklist = useProjectStore((s) => s.complianceChecklist);
  const risks = useProjectStore((s) => s.complianceRisks);
  const resetCompliance = useProjectStore((s) => s.resetCompliance);

  const [tab, setTab] = useState<Tab>("overview");
  const [statusMsg, setStatusMsg] = useState("");

  const signals = useMemo(
    () =>
      deriveComplianceSignals({
        blocks: project.blocks.map((b) => ({ id: b.id, name: b.name, category: b.category, status: b.status })),
        ipTarget: enclosureConcept.ipTarget,
        materialAssumption: enclosureConcept.materialAssumption,
        powerAdapterSupplied: false,
        pilotOrCommercialIntent: true,
      }),
    [project.blocks, enclosureConcept.ipTarget, enclosureConcept.materialAssumption],
  );
  const deps = useMemo(() => ({ areas, checklist, risks, signals }), [areas, checklist, risks, signals]);
  const summary = useMemo(() => summarizeCompliance(areas, checklist, risks), [areas, checklist, risks]);
  const readiness = useMemo(() => computeComplianceReadiness(deps), [deps]);
  const warnings = useMemo(() => computeComplianceWarnings(deps), [deps]);

  const relevantNow = areas.filter((a) => a.relevance === "relevant_now");
  const relevantLater = areas.filter((a) => a.relevance === "relevant_later" || a.relevance === "needs_advisor");
  const triggerFeatures = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const a of areas) for (const f of a.linkedHardwareFeatures) {
      if (!map.has(f)) map.set(f, []);
      map.get(f)!.push(a.name);
    }
    return [...map.entries()];
  }, [areas]);
  const topRisks = openRisks(risks).filter((r) => r.severity === "high" || r.severity === "critical");

  const download = (base: string, ext: string, content: string, mime: string) => {
    downloadTextFile(makeFilename(project, base, ext), content, mime);
    setStatusMsg(`Downloaded ${base}.${ext}`);
  };

  return (
    <div className="space-y-4">
      <PanelHeader
        title="Hardware Compliance Pre-Check"
        description="Identify early regulatory/compliance considerations for Bloomii hardware before pilot/commercialization. A structured pre-check, documentation checklist and advisor question list."
        actions={<Button onClick={resetCompliance} variant="amber"><RotateCcw size={14} /> Reset</Button>}
      />

      <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
        <ShieldAlert size={14} className="mt-0.5 shrink-0" />
        <span>{COMPLIANCE_DISCLAIMER}</span>
      </div>

      <div className="grid grid-cols-2 gap-2.5 md:grid-cols-3 xl:grid-cols-6">
        <StatCard label="Areas" value={summary.totalAreas} />
        <StatCard label="Relevant now" value={summary.relevantNow} />
        <StatCard label="Relevant later" value={summary.relevantLater} />
        <StatCard label="Must-before-commercial open" value={summary.mustOpen} tone={summary.mustOpen ? "text-amber-600" : undefined} />
        <StatCard label="Open risks (high/crit)" value={summary.risksHighOrCriticalOpen} tone={summary.risksHighOrCriticalOpen ? "text-orange-600" : undefined} />
        <StatCard label="Awareness score" value={readiness.score} tone={readiness.criticalWarnings ? "text-red-600" : undefined} />
      </div>

      <div className="flex flex-wrap gap-1 border-b border-greenhouse-100">
        {TABS.map((t) => (
          <button key={t.key} onClick={() => setTab(t.key)} className={`border-b-2 px-3 py-2 text-sm font-medium transition-colors ${tab === t.key ? "border-greenhouse-500 text-greenhouse-700" : "border-transparent text-slate-500 hover:text-slate-700"}`}>{t.label}</button>
        ))}
      </div>

      {tab === "overview" && (
        <div className="space-y-4">
          <SectionCard title="This is a pre-check only" description="It does not certify the product, is not legal advice, and does not replace qualified compliance testing or regulatory advisors.">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <div>
                <h4 className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Current product scope (Rev 0.1)</h4>
                <ul className="space-y-0.5 text-xs text-slate-600">
                  <li>USB-powered low-voltage greenhouse device</li>
                  <li>ESP32-class Wi-Fi/BLE module</li>
                  <li>Temp/humidity + light sensors, wired soil probe</li>
                  <li>No mains switching, no automation, no battery-first architecture</li>
                  <li>Possible future battery/accessory variants (out of scope now)</li>
                </ul>
              </div>
              <div>
                <h4 className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Hardware signals detected</h4>
                <div className="flex flex-wrap gap-1.5">
                  <Badge tone={signals.hasRadio ? "amber" : "slate"}>Radio: {signals.hasRadio ? "yes" : "no"}</Badge>
                  <Badge tone={signals.hasBatteryCharger ? "red" : "slate"}>Battery/charger: {signals.hasBatteryCharger ? "yes" : "no"}</Badge>
                  <Badge tone={signals.hasMainsOrRelay ? "red" : "slate"}>Mains/relay: {signals.hasMainsOrRelay ? "yes" : "no"}</Badge>
                  <Badge tone={signals.ipRatingClaimed ? "amber" : "slate"}>IP claim: {signals.ipRatingClaimed ? "yes" : "no"}</Badge>
                  <Badge tone={signals.enclosureMaterialKnown ? "green" : "amber"}>Material decided: {signals.enclosureMaterialKnown ? "yes" : "no"}</Badge>
                </div>
              </div>
            </div>
          </SectionCard>

          <SectionCard title="Pre-check warnings" description="Awareness-level nudges based on current hardware signals and area status.">
            <NoteList items={warnings.map((w) => ({ id: w.id, severity: w.severity === "critical" ? "critical" : w.severity === "warning" ? "warning" : "info", message: `${w.message} → ${w.recommendation}` }))} />
          </SectionCard>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Card className="p-3">
              <h3 className="mb-2 text-sm font-semibold text-greenhouse-800">Relevant now</h3>
              <ul className="space-y-1">
                {relevantNow.map((a) => (
                  <li key={a.id} className="flex items-center justify-between text-xs"><span className="text-slate-700">{a.name}</span><Badge tone={AREA_STATUS_TONE[a.status]}>{AREA_STATUS_LABEL[a.status]}</Badge></li>
                ))}
                {relevantNow.length === 0 && <li className="text-xs text-slate-400">None flagged relevant now.</li>}
              </ul>
            </Card>
            <Card className="p-3">
              <h3 className="mb-2 text-sm font-semibold text-greenhouse-800">Relevant later / needs advisor</h3>
              <ul className="space-y-1">
                {relevantLater.map((a) => (
                  <li key={a.id} className="flex items-center justify-between text-xs"><span className="text-slate-700">{a.name} <span className="text-slate-400">· {REGION_LABEL[a.region]}</span></span><Badge tone={RELEVANCE_TONE[a.relevance]}>{RELEVANCE_LABEL[a.relevance]}</Badge></li>
                ))}
              </ul>
            </Card>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Card className="p-3">
              <h3 className="mb-2 text-sm font-semibold text-greenhouse-800">Hardware features that trigger compliance areas</h3>
              <ul className="space-y-1">
                {triggerFeatures.map(([feature, areaNames]) => (
                  <li key={feature} className="text-xs text-slate-600"><span className="font-medium text-slate-700">{feature}:</span> {areaNames.join(", ")}</li>
                ))}
              </ul>
            </Card>
            <Card className="p-3">
              <h3 className="mb-2 text-sm font-semibold text-greenhouse-800">Biggest open risks</h3>
              {topRisks.length === 0 ? <p className="text-xs text-slate-400">No open high/critical risks.</p> : (
                <ul className="space-y-1">
                  {topRisks.map((r) => (
                    <li key={r.id} className="flex items-center gap-2 text-xs"><Badge tone={SEVERITY_TONE[r.severity]}>{SEVERITY_LABEL[r.severity]}</Badge><span className="text-slate-700">{r.title}</span></li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        </div>
      )}

      {tab === "checklist" && <ComplianceChecklist />}
      {tab === "risks" && <ComplianceRiskPanel />}
      {tab === "documentation" && <DocumentationChecklist />}
      {tab === "advisors" && <RegulatoryQuestionList />}

      {tab === "export" && (
        <SectionCard title="Exports" description="Deterministic compliance pre-check artifacts. Every document carries the pre-check disclaimer.">
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => download("compliance_precheck_report", "md", exportCompliancePrecheckReport(areas, checklist, risks, signals), "text/markdown")}><Download size={14} /> compliance_precheck_report.md</Button>
            <Button onClick={() => download("compliance_checklist", "csv", exportComplianceChecklistCsv(areas, checklist), "text/csv")}><Download size={14} /> compliance_checklist.csv</Button>
            <Button onClick={() => download("regulatory_advisor_questions", "md", exportRegulatoryAdvisorQuestions(areas, risks), "text/markdown")}><Download size={14} /> regulatory_advisor_questions.md</Button>
            <Button onClick={() => download("pilot_user_warning_notes", "md", exportPilotUserWarningNotes(), "text/markdown")}><Download size={14} /> pilot_user_warning_notes.md</Button>
            <Button onClick={() => download("documentation_needed_for_commercialization", "md", exportDocumentationNeeded(areas, checklist), "text/markdown")}><Download size={14} /> documentation_needed_for_commercialization.md</Button>
          </div>
        </SectionCard>
      )}

      {statusMsg && <p className="text-xs text-greenhouse-700">{statusMsg}</p>}
    </div>
  );
}
