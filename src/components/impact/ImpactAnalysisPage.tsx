import { useMemo, useState } from "react";
import { Radar, Download } from "lucide-react";
import { useProjectStore } from "@/store/useProjectStore";
import { useCockpitInput } from "@/components/shared/useCockpitInput";
import { Button, PanelHeader, SectionCard } from "@/components/ui";
import { downloadTextFile, makeFilename } from "@/lib/export";
import {
  IMPACT_DISCLAIMER,
  analyzeImpact,
  buildImpactContext,
  buildPredefinedScenarios,
  detectStaleArtifacts,
  exportAffectedArtifactsCsv,
  exportImpactAnalysisMarkdown,
  exportRequiredActionsMarkdown,
  exportRevisionChangeRequestMarkdown,
  exportStaleArtifactsMarkdown,
  type ImpactResult,
  type ImpactScenario,
} from "@/lib/impact";
import { ImpactScenarioBuilder } from "./ImpactScenarioBuilder";
import { ChangeSimulationPanel } from "./ChangeSimulationPanel";
import { ImpactResultView } from "./ImpactResultView";
import { StaleArtifactPanel } from "./StaleArtifactPanel";
import { AffectedArtifactTable } from "./AffectedArtifactTable";

type Tab = "builder" | "predefined" | "result" | "stale" | "actions" | "export";
const TABS: { key: Tab; label: string }[] = [
  { key: "builder", label: "Scenario Builder" },
  { key: "predefined", label: "Predefined Scenarios" },
  { key: "result", label: "Impact Results" },
  { key: "stale", label: "Stale Artifacts" },
  { key: "actions", label: "Required Actions" },
  { key: "export", label: "Export" },
];

export function ImpactAnalysisPage() {
  const input = useCockpitInput();
  const ruleSuppressions = useProjectStore((s) => s.ruleSuppressions);
  const [tab, setTab] = useState<Tab>("predefined");
  const [active, setActive] = useState<{ scenario: ImpactScenario; result: ImpactResult } | null>(null);
  const [statusMsg, setStatusMsg] = useState("");

  // Base context (expert_review) just to resolve node ids for scenario building.
  const baseCtx = useMemo(() => buildImpactContext(input, "expert_review", ruleSuppressions), [input, ruleSuppressions]);
  const scenarios = useMemo(() => buildPredefinedScenarios(baseCtx.index), [baseCtx.index]);
  const projectStale = useMemo(() => detectStaleArtifacts(input), [input]);

  const run = (scenario: ImpactScenario) => {
    const ctx = buildImpactContext(input, scenario.targetStage, ruleSuppressions);
    const result = analyzeImpact(scenario, ctx);
    setActive({ scenario, result });
    setTab("result");
  };

  const download = (base: string, ext: string, content: string, mime: string) => {
    downloadTextFile(makeFilename(input.project, base, ext), content, mime);
    setStatusMsg(`Downloaded ${base}.${ext}`);
  };

  return (
    <div className="space-y-4">
      <PanelHeader
        title="Artifact Impact Analysis"
        description="See what upstream and downstream artifacts a proposed hardware change affects — using the Knowledge Graph and design rules. Analysis only; nothing is applied automatically."
      />

      <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
        <Radar size={14} className="mt-0.5 shrink-0" />
        <span>{IMPACT_DISCLAIMER}</span>
      </div>

      <div className="flex flex-wrap gap-1 border-b border-greenhouse-100">
        {TABS.map((t) => (
          <button key={t.key} onClick={() => setTab(t.key)} className={`border-b-2 px-3 py-2 text-sm font-medium transition-colors ${tab === t.key ? "border-greenhouse-500 text-greenhouse-700" : "border-transparent text-slate-500 hover:text-slate-700"}`}>{t.label}</button>
        ))}
      </div>

      {tab === "builder" && <ImpactScenarioBuilder index={baseCtx.index} onRun={run} />}
      {tab === "predefined" && <ChangeSimulationPanel scenarios={scenarios} onRun={run} />}

      {tab === "result" && (active ? <ImpactResultView scenario={active.scenario} result={active.result} /> : (
        <SectionCard title="No analysis yet" description="Run a predefined scenario or build one to see impact results."><p className="text-xs text-slate-400">Choose a scenario first.</p></SectionCard>
      ))}

      {tab === "stale" && (
        <div className="space-y-4">
          <StaleArtifactPanel stale={active ? active.result.staleArtifacts : projectStale} />
          {!active && projectStale.length === 0 && <p className="text-[11px] text-slate-400">Stale artifacts appear here once design changes exist or after running a scenario.</p>}
        </div>
      )}

      {tab === "actions" && (
        active ? (
          <SectionCard title="Required update actions" description={`For: ${active.scenario.title}`}>
            <ul className="space-y-1.5">
              {active.result.requiredActions.map((ra) => (
                <li key={ra.id} className="text-xs text-slate-700"><span className="font-medium">{ra.title}</span> — <span className="text-slate-500">{ra.detail}</span></li>
              ))}
            </ul>
            <div className="mt-3">
              <h4 className="mb-1.5 text-sm font-semibold text-slate-700">Affected artifacts</h4>
              <AffectedArtifactTable artifacts={active.result.affectedArtifacts} />
            </div>
          </SectionCard>
        ) : (
          <SectionCard title="No analysis yet" description="Run a scenario to generate required actions."><p className="text-xs text-slate-400">Choose a scenario first.</p></SectionCard>
        )
      )}

      {tab === "export" && (
        <SectionCard title="Exports" description="Deterministic impact-analysis artifacts for the current scenario.">
          {!active ? <p className="text-xs text-slate-400">Run a scenario first to enable exports.</p> : (
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => download(`impact_analysis_${active.scenario.id}`, "md", exportImpactAnalysisMarkdown(active.scenario, active.result), "text/markdown")}><Download size={14} /> impact_analysis_{active.scenario.id}.md</Button>
              <Button onClick={() => download("affected_artifacts", "csv", exportAffectedArtifactsCsv(active.result), "text/csv")}><Download size={14} /> affected_artifacts.csv</Button>
              <Button onClick={() => download("stale_artifacts", "md", exportStaleArtifactsMarkdown(active.result), "text/markdown")}><Download size={14} /> stale_artifacts.md</Button>
              <Button onClick={() => download("required_update_actions", "md", exportRequiredActionsMarkdown(active.result), "text/markdown")}><Download size={14} /> required_update_actions.md</Button>
              <Button onClick={() => download("revision_change_request", "md", exportRevisionChangeRequestMarkdown(active.scenario, active.result), "text/markdown")}><Download size={14} /> revision_change_request.md</Button>
            </div>
          )}
        </SectionCard>
      )}

      {statusMsg && <p className="text-xs text-greenhouse-700">{statusMsg}</p>}
    </div>
  );
}
