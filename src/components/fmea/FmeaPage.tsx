import { useMemo, useState } from "react";
import { Activity, Plus, RotateCcw, Download, Table2, Grid3x3, ShieldCheck, ListChecks, AlertTriangle } from "lucide-react";
import { useProjectStore } from "@/store/useProjectStore";
import { Badge, Button, Card, PanelHeader, SectionCard, Select } from "@/components/ui";
import { downloadTextFile, makeFilename } from "@/lib/export";
import {
  CRITICALITIES,
  CRITICALITY_LABEL,
  FMEA_DISCLAIMER,
  FMEA_SUBSYSTEMS,
  MITIGATION_STATUSES,
  MITIGATION_STATUS_LABEL,
  SUBSYSTEM_LABEL,
  exportFmeaCsv,
  exportFmeaMarkdown,
  exportMitigationPlan,
  exportTestCoverageGaps,
  exportTopHardwareRisks,
  fmeaBlocksPilot,
  sortByRpn,
  summarizeFmea,
  type Criticality,
  type FmeaDueStage,
  type FmeaSubsystem,
  type MitigationStatus,
} from "@/lib/fmea";
import { FmeaTable } from "./FmeaTable";
import { FmeaRiskHeatmap } from "./FmeaRiskHeatmap";
import { FmeaCoveragePanel } from "./FmeaCoveragePanel";
import { FmeaMitigationPlanner } from "./FmeaMitigationPlanner";
import { FmeaItemDrawer } from "./FmeaItemDrawer";

type Tab = "table" | "heatmap" | "coverage" | "mitigation";
const TABS: { key: Tab; label: string; icon: React.ReactNode }[] = [
  { key: "table", label: "FMEA table", icon: <Table2 size={14} /> },
  { key: "heatmap", label: "Heatmap", icon: <Grid3x3 size={14} /> },
  { key: "coverage", label: "Coverage", icon: <ShieldCheck size={14} /> },
  { key: "mitigation", label: "Mitigation planner", icon: <ListChecks size={14} /> },
];

const BEFORE_PCB: FmeaDueStage[] = ["before_schematic_review", "before_pcb_layout", "before_pcb_manufacture"];
const BEFORE_PILOT: FmeaDueStage[] = ["before_bringup", "before_greenhouse_test", "before_pilot"];

function StatCard({ label, value, tone }: { label: string; value: number; tone?: string }) {
  return (
    <Card className="p-3">
      <div className="text-[11px] text-slate-500">{label}</div>
      <div className={`mt-0.5 text-lg font-bold ${tone ?? "text-slate-800"}`}>{value}</div>
    </Card>
  );
}

export function FmeaPage() {
  const project = useProjectStore((s) => s.project);
  const items = useProjectStore((s) => s.fmeaItems);
  const requirements = useProjectStore((s) => s.traceabilityRequirements);
  const updateFmeaItem = useProjectStore((s) => s.updateFmeaItem);
  const addFmeaItem = useProjectStore((s) => s.addFmeaItem);
  const setFmeaMitigationStatus = useProjectStore((s) => s.setFmeaMitigationStatus);
  const createFmeaTestCase = useProjectStore((s) => s.createFmeaTestCase);
  const createFmeaPcbConstraint = useProjectStore((s) => s.createFmeaPcbConstraint);
  const createFmeaRevisionChange = useProjectStore((s) => s.createFmeaRevisionChange);
  const resetFmea = useProjectStore((s) => s.resetFmea);

  const [tab, setTab] = useState<Tab>("table");
  const [openId, setOpenId] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState("");
  const [subsystem, setSubsystem] = useState<FmeaSubsystem | "all">("all");
  const [mitigation, setMitigation] = useState<MitigationStatus | "all">("all");
  const [crit, setCrit] = useState<Set<Criticality>>(new Set());
  const [toggles, setToggles] = useState<Set<string>>(new Set());

  const summary = useMemo(() => summarizeFmea(items), [items]);
  const pilotBlockers = useMemo(() => fmeaBlocksPilot(items), [items]);
  const requirementOptions = useMemo(() => requirements.map((r) => ({ value: r.id, label: `${r.requirementCode} — ${r.title}` })), [requirements]);

  const toggle = (key: string) => {
    const next = new Set(toggles);
    next.has(key) ? next.delete(key) : next.add(key);
    setToggles(next);
  };
  const toggleCrit = (c: Criticality) => {
    const next = new Set(crit);
    next.has(c) ? next.delete(c) : next.add(c);
    setCrit(next);
  };

  const filtered = sortByRpn(items).filter((i) => {
    if (subsystem !== "all" && i.subsystem !== subsystem) return false;
    if (mitigation !== "all" && i.mitigationStatus !== mitigation) return false;
    if (crit.size > 0 && !crit.has(i.criticality)) return false;
    if (toggles.has("no_test") && i.linkedTestCaseIds.length > 0) return false;
    if (toggles.has("no_requirement") && i.linkedRequirementIds.length > 0) return false;
    if (toggles.has("before_pcb") && !BEFORE_PCB.includes(i.dueStage)) return false;
    if (toggles.has("before_pilot") && !BEFORE_PILOT.includes(i.dueStage)) return false;
    return true;
  });

  const openItem = openId ? items.find((i) => i.id === openId) ?? null : null;

  const download = (base: string, ext: string, content: string, mime: string) => {
    downloadTextFile(makeFilename(project, base, ext), content, mime);
    setStatusMsg(`Downloaded ${base}.${ext}`);
  };

  return (
    <div className="space-y-4">
      <PanelHeader
        title="FMEA"
        description="Failure Mode and Effects Analysis for the Bloomii MVP hardware — S/O/D scoring, RPN, mitigations, coverage and revision status."
        actions={
          <>
            <Button variant="primary" onClick={() => setOpenId(addFmeaItem())}><Plus size={14} /> Add item</Button>
            <Button onClick={resetFmea} variant="amber"><RotateCcw size={14} /> Reset</Button>
          </>
        }
      />

      <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
        <Activity size={14} className="mt-0.5 shrink-0" />
        <span>{FMEA_DISCLAIMER}</span>
      </div>

      {pilotBlockers.length > 0 && (
        <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          <AlertTriangle size={14} className="mt-0.5 shrink-0" />
          <span><strong>{pilotBlockers.length} unresolved critical failure mode(s)</strong> — these should hold a pilot batch until mitigated/verified: {pilotBlockers.map((i) => i.fmeaCode).join(", ")}.</span>
        </div>
      )}

      {/* Summary cards */}
      <div className="grid grid-cols-2 gap-2.5 md:grid-cols-4 xl:grid-cols-7">
        <StatCard label="Total items" value={summary.total} />
        <StatCard label="Critical" value={summary.critical} tone={summary.critical ? "text-red-600" : undefined} />
        <StatCard label="High" value={summary.high} tone={summary.high ? "text-orange-600" : undefined} />
        <StatCard label="Unmitigated" value={summary.unmitigated} tone={summary.unmitigated ? "text-amber-600" : undefined} />
        <StatCard label="No test coverage" value={summary.noTestCoverage} tone={summary.noTestCoverage ? "text-amber-600" : undefined} />
        <StatCard label="Due before PCB" value={summary.dueBeforePcb} />
        <StatCard label="Due before pilot" value={summary.dueBeforePilot} />
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-1 border-b border-greenhouse-100">
        {TABS.map((t) => (
          <button key={t.key} onClick={() => setTab(t.key)} className={`flex items-center gap-1.5 border-b-2 px-3 py-2 text-sm font-medium transition-colors ${tab === t.key ? "border-greenhouse-500 text-greenhouse-700" : "border-transparent text-slate-500 hover:text-slate-700"}`}>
            {t.icon} {t.label}
          </button>
        ))}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="w-48"><Select value={subsystem} onChange={(v) => setSubsystem(v as FmeaSubsystem | "all")} options={[{ value: "all", label: "All subsystems" }, ...FMEA_SUBSYSTEMS.map((s) => ({ value: s, label: SUBSYSTEM_LABEL[s] }))]} /></div>
        <div className="w-44"><Select value={mitigation} onChange={(v) => setMitigation(v as MitigationStatus | "all")} options={[{ value: "all", label: "All statuses" }, ...MITIGATION_STATUSES.map((s) => ({ value: s, label: MITIGATION_STATUS_LABEL[s] }))]} /></div>
        {CRITICALITIES.map((c) => (
          <button key={c} onClick={() => toggleCrit(c)} className={`rounded-full border px-2.5 py-1 text-xs font-medium ${crit.has(c) ? "border-greenhouse-500 bg-greenhouse-500 text-white" : "border-greenhouse-100 bg-white text-slate-600 hover:bg-greenhouse-50"}`}>{CRITICALITY_LABEL[c]}</button>
        ))}
        {[
          { key: "no_test", label: "No test" },
          { key: "no_requirement", label: "No requirement" },
          { key: "before_pcb", label: "Before PCB" },
          { key: "before_pilot", label: "Before pilot" },
        ].map((t) => (
          <button key={t.key} onClick={() => toggle(t.key)} className={`rounded-full border px-2.5 py-1 text-xs font-medium ${toggles.has(t.key) ? "border-greenhouse-500 bg-greenhouse-500 text-white" : "border-greenhouse-100 bg-white text-slate-600 hover:bg-greenhouse-50"}`}>{t.label}</button>
        ))}
        {(crit.size > 0 || toggles.size > 0 || subsystem !== "all" || mitigation !== "all") && (
          <button onClick={() => { setCrit(new Set()); setToggles(new Set()); setSubsystem("all"); setMitigation("all"); }} className="text-xs text-slate-400 hover:text-slate-600">Clear</button>
        )}
        <Badge tone="slate">{filtered.length} shown</Badge>
      </div>

      {tab === "table" && <FmeaTable items={filtered} onSelect={setOpenId} selectedId={openId} />}
      {tab === "heatmap" && (
        <SectionCard title="Risk heatmap" description="Severity × Occurrence. Cell shade = max RPN, number = item count.">
          <FmeaRiskHeatmap items={filtered} onPick={(sev, occ) => { const hit = filtered.find((i) => i.severity === sev && i.occurrence === occ); if (hit) setOpenId(hit.id); }} />
        </SectionCard>
      )}
      {tab === "coverage" && (
        <SectionCard title="Coverage" description="Test / requirement / mitigation coverage + risk-based test gaps.">
          <FmeaCoveragePanel items={items} onSelect={setOpenId} />
        </SectionCard>
      )}
      {tab === "mitigation" && (
        <SectionCard title="Mitigation planner" description="Unmitigated high/critical items + recommended next actions.">
          <FmeaMitigationPlanner items={items} onSelect={setOpenId} onSetStatus={setFmeaMitigationStatus} />
        </SectionCard>
      )}

      {/* Exports */}
      <SectionCard title="Exports" description="Deterministic FMEA artifacts.">
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => download("bloomii_hardware_fmea", "md", exportFmeaMarkdown(items), "text/markdown")}><Download size={14} /> bloomii_hardware_fmea.md</Button>
          <Button onClick={() => download("bloomii_hardware_fmea", "csv", exportFmeaCsv(items), "text/csv")}><Download size={14} /> bloomii_hardware_fmea.csv</Button>
          <Button onClick={() => download("top_hardware_risks", "md", exportTopHardwareRisks(items), "text/markdown")}><Download size={14} /> top_hardware_risks.md</Button>
          <Button onClick={() => download("fmea_mitigation_plan", "md", exportMitigationPlan(items), "text/markdown")}><Download size={14} /> fmea_mitigation_plan.md</Button>
          <Button onClick={() => download("fmea_test_coverage_gaps", "md", exportTestCoverageGaps(items), "text/markdown")}><Download size={14} /> fmea_test_coverage_gaps.md</Button>
        </div>
        {statusMsg && <p className="mt-2 text-xs text-greenhouse-700">{statusMsg}</p>}
      </SectionCard>

      {openItem && (
        <FmeaItemDrawer
          item={openItem}
          requirementOptions={requirementOptions}
          onUpdate={(patch) => updateFmeaItem(openItem.id, patch)}
          onCreateTest={() => createFmeaTestCase(openItem.id)}
          onCreatePcb={() => createFmeaPcbConstraint(openItem.id)}
          onCreateChange={() => createFmeaRevisionChange(openItem.id)}
          onLinkRequirement={(rid) => updateFmeaItem(openItem.id, { linkedRequirementIds: [...new Set([...openItem.linkedRequirementIds, rid])] })}
          onSetStatus={(status) => setFmeaMitigationStatus(openItem.id, status)}
          onClose={() => setOpenId(null)}
        />
      )}
    </div>
  );
}
