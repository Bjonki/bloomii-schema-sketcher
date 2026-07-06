import { useMemo, useState } from "react";
import { Download, RotateCcw, TriangleAlert, Plus, CheckCircle2, XCircle, CircleDashed, Ban } from "lucide-react";
import { useProjectStore } from "@/store/useProjectStore";
import {
  STAGE_LABEL,
  STATUS_LABEL,
  exportBenchBringupChecklist,
  exportGreenhouseFieldTestLogCsv,
  exportPilotReadinessChecklist,
  exportTestCasesCsv,
  exportTestPlanMarkdown,
  summarizeTestPlan,
  TEST_PLAN_DISCLAIMER,
  type TestStatus,
} from "@/lib/testing";
import { downloadTextFile, makeFilename } from "@/lib/export";
import { Badge, Button, Card, PanelHeader } from "@/components/ui";
import { TestCaseCard } from "./TestCaseCard";
import { TestCoverageMatrix } from "./TestCoverageMatrix";
import { TestRunTemplate } from "./TestRunTemplate";

type Tab = "phases" | "coverage" | "equipment" | "runsheet";

const STATUS_FILTERS: TestStatus[] = ["not_started", "in_progress", "passed", "failed", "blocked", "deferred"];

function SummaryCard({ icon, label, value, tone }: { icon: React.ReactNode; label: string; value: string; tone: string }) {
  return (
    <Card className="p-3">
      <div className="flex items-center gap-2.5">
        <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${tone}`}>{icon}</span>
        <div className="min-w-0">
          <div className="text-lg font-bold leading-none text-slate-800">{value}</div>
          <div className="mt-0.5 text-[11px] leading-tight text-slate-500">{label}</div>
        </div>
      </div>
    </Card>
  );
}

export function TestPlanPage() {
  const project = useProjectStore((s) => s.project);
  const plan = useProjectStore((s) => s.testPlan);
  const reset = useProjectStore((s) => s.resetTestPlan);
  const addTestCase = useProjectStore((s) => s.addTestCase);

  const [tab, setTab] = useState<Tab>("phases");
  const [statusFilter, setStatusFilter] = useState<Set<TestStatus>>(new Set());
  const [status, setStatus] = useState("");

  const summary = useMemo(() => summarizeTestPlan(plan), [plan]);
  const phasesSorted = useMemo(() => [...plan.testPhases].sort((a, b) => a.order - b.order), [plan.testPhases]);

  const matches = (s: TestStatus) => statusFilter.size === 0 || statusFilter.has(s);
  const toggleStatus = (s: TestStatus) => {
    const next = new Set(statusFilter);
    next.has(s) ? next.delete(s) : next.add(s);
    setStatusFilter(next);
  };

  const download = (kind: string) => {
    let content = "", file = "", mime = "text/markdown";
    switch (kind) {
      case "plan": content = exportTestPlanMarkdown(plan); file = makeFilename(project, "prototype_test_plan", "md"); break;
      case "cases": content = exportTestCasesCsv(plan); file = makeFilename(project, "test_cases", "csv"); mime = "text/csv"; break;
      case "pilot": content = exportPilotReadinessChecklist(plan); file = makeFilename(project, "pilot_readiness_checklist", "md"); break;
      case "field": content = exportGreenhouseFieldTestLogCsv(plan); file = makeFilename(project, "greenhouse_field_test_log", "csv"); mime = "text/csv"; break;
      case "bench": content = exportBenchBringupChecklist(plan); file = makeFilename(project, "bench_bringup_checklist", "md"); break;
    }
    downloadTextFile(file, content, mime);
    setStatus(`Downloaded ${file}.`);
  };

  const tabs: { id: Tab; label: string }[] = [
    { id: "phases", label: "Phases & Cases" },
    { id: "coverage", label: "Coverage" },
    { id: "equipment", label: "Equipment & Readiness" },
    { id: "runsheet", label: "Run Sheet" },
  ];

  return (
    <div>
      <PanelHeader
        title="Test Plan"
        description="Bench, firmware, sensor, enclosure, connectivity and greenhouse validation plans to de-risk the hardware before PCB, pilot and commercial decisions."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="green">{summary.passed} passed</Badge>
            <Badge tone="red">{summary.failedMust} must failed</Badge>
            <Badge tone="amber">{summary.mustNotPassed} must open</Badge>
            <Button onClick={reset} title="Restore default test plan">
              <RotateCcw size={13} /> Reset
            </Button>
          </div>
        }
      />

      <div className="mb-4 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
        <TriangleAlert size={15} className="mt-0.5 shrink-0" />
        <span>{TEST_PLAN_DISCLAIMER}</span>
      </div>

      <div className="mb-4 grid grid-cols-2 gap-2.5 md:grid-cols-4">
        <SummaryCard icon={<CheckCircle2 size={17} className="text-greenhouse-700" />} tone="bg-greenhouse-100" label="Passed" value={`${summary.passed}/${summary.total}`} />
        <SummaryCard icon={<XCircle size={17} className="text-red-600" />} tone="bg-red-100" label="Failed" value={String(summary.failed)} />
        <SummaryCard icon={<Ban size={17} className="text-orange-600" />} tone="bg-orange-100" label="Blocked" value={String(summary.blocked)} />
        <SummaryCard icon={<CircleDashed size={17} className="text-slate-500" />} tone="bg-slate-100" label="Must-tests open" value={String(summary.mustNotPassed)} />
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Button onClick={() => download("plan")} variant="primary"><Download size={13} /> Plan .md</Button>
        <Button onClick={() => download("cases")}><Download size={13} /> Cases CSV</Button>
        <Button onClick={() => download("pilot")}><Download size={13} /> Pilot readiness</Button>
        <Button onClick={() => download("field")}><Download size={13} /> Field log CSV</Button>
        <Button onClick={() => download("bench")}><Download size={13} /> Bench checklist</Button>
      </div>

      {status && <p className="mb-3 text-xs text-greenhouse-600">{status}</p>}

      <div className="mb-4 flex gap-1 border-b border-greenhouse-100">
        {tabs.map((t) => (
          <button key={t.id} onClick={() => setTab(t.id)} className={`-mb-px border-b-2 px-3 py-2 text-sm font-medium transition-colors ${tab === t.id ? "border-greenhouse-600 text-greenhouse-800" : "border-transparent text-slate-500 hover:text-slate-700"}`}>
            {t.label}
          </button>
        ))}
      </div>

      {tab === "phases" && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-1.5">
            {STATUS_FILTERS.map((s) => (
              <button key={s} onClick={() => toggleStatus(s)} className={`rounded-full border px-2.5 py-1 text-[11px] font-medium ${statusFilter.has(s) ? "border-greenhouse-500 bg-greenhouse-600 text-white" : "border-greenhouse-100 bg-white text-slate-600 hover:bg-greenhouse-50"}`}>
                {STATUS_LABEL[s]}
              </button>
            ))}
          </div>

          {phasesSorted.map((phase) => {
            const cases = plan.testCases.filter((c) => c.phase === phase.id && matches(c.status));
            return (
              <div key={phase.id}>
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="flex items-center gap-2 text-sm font-semibold text-greenhouse-800">
                      <span className="flex h-5 w-5 items-center justify-center rounded-full bg-greenhouse-600 text-[11px] font-bold text-white">{phase.order}</span>
                      {phase.name}
                      <Badge tone="slate">{STAGE_LABEL[phase.stage]}</Badge>
                    </h3>
                    <p className="mt-0.5 text-[11px] text-slate-400">{phase.purpose}</p>
                  </div>
                  <Button onClick={() => addTestCase(phase.id)}><Plus size={13} /> Add case</Button>
                </div>
                <div className="mb-2 grid grid-cols-1 gap-1 text-[11px] text-slate-500 sm:grid-cols-2">
                  <span><strong>Entry:</strong> {phase.entryCriteria.join("; ")}</span>
                  <span><strong>Exit:</strong> {phase.exitCriteria.join("; ")}</span>
                </div>
                <div className="space-y-2">
                  {cases.map((c) => <TestCaseCard key={c.id} testCase={c} project={project} />)}
                  {cases.length === 0 && <p className="text-xs text-slate-400">No cases match the active filters.</p>}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {tab === "coverage" && <TestCoverageMatrix />}

      {tab === "equipment" && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Card className="p-4">
            <h3 className="mb-2 text-sm font-semibold text-slate-700">Required equipment</h3>
            <ul className="list-disc space-y-0.5 pl-5 text-xs text-slate-600">
              {plan.requiredEquipment.map((e, i) => <li key={i}>{e}</li>)}
            </ul>
          </Card>
          <Card className="p-4">
            <h3 className="mb-2 text-sm font-semibold text-slate-700">Pilot may proceed only if</h3>
            <ul className="space-y-1 text-xs text-slate-600">
              {plan.pilotReadinessCriteria.map((c, i) => (
                <li key={i} className="flex items-start gap-1.5">
                  <input type="checkbox" className="mt-0.5" readOnly />
                  <span>{c}</span>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      )}

      {tab === "runsheet" && <TestRunTemplate />}
    </div>
  );
}
