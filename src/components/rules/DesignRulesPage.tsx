import { useMemo, useState } from "react";
import { Gavel, Download, RotateCcw, Trash2 } from "lucide-react";
import { useProjectStore } from "@/store/useProjectStore";
import { useCockpitInput } from "@/components/shared/useCockpitInput";
import { Badge, Button, PanelHeader, SectionCard, Select } from "@/components/ui";
import { downloadTextFile, makeFilename } from "@/lib/export";
import {
  BLOCKING_STAGE_LABEL,
  CATEGORY_LABEL,
  RULES_DISCLAIMER,
  RULE_STAGES,
  SEVERITY_TONE,
  STAGE_LABEL,
  buildDefaultBloomiiRules,
  buildRuleContext,
  evaluateRules,
  exportDesignRuleReport,
  exportDesignRuleResultsCsv,
  exportPcbBlockers,
  exportPilotBlockers,
  exportStageReadinessBlockers,
  exportSuppressedRules,
  isSuppressionActive,
  type RuleResult,
  type RuleStage,
} from "@/lib/rules";
import { RuleSetSummary } from "./RuleSetSummary";
import { RuleResultTable } from "./RuleResultTable";
import { StageReadinessRulesPanel } from "./StageReadinessRulesPanel";
import { RuleDetailDrawer } from "./RuleDetailDrawer";
import { RuleSuppressionDialog } from "./RuleSuppressionDialog";

type Tab = "summary" | "results" | "stages" | "suppressions" | "library" | "export";
const TABS: { key: Tab; label: string }[] = [
  { key: "summary", label: "Summary" },
  { key: "results", label: "Rule Results" },
  { key: "stages", label: "Stage Readiness" },
  { key: "suppressions", label: "Suppressions" },
  { key: "library", label: "Rule Library" },
  { key: "export", label: "Export" },
];

export function DesignRulesPage() {
  const input = useCockpitInput();
  const ruleSuppressions = useProjectStore((s) => s.ruleSuppressions);
  const removeRuleSuppression = useProjectStore((s) => s.removeRuleSuppression);
  const resetRuleSuppressions = useProjectStore((s) => s.resetRuleSuppressions);

  const [tab, setTab] = useState<Tab>("summary");
  const [stage, setStage] = useState<RuleStage>("expert_review");
  const [selected, setSelected] = useState<RuleResult | null>(null);
  const [suppressing, setSuppressing] = useState<RuleResult | null>(null);
  const [statusMsg, setStatusMsg] = useState("");

  const rules = useMemo(() => buildDefaultBloomiiRules(), []);
  const ctx = useMemo(() => buildRuleContext(input, stage, ruleSuppressions), [input, stage, ruleSuppressions]);
  const { results, summary } = useMemo(() => evaluateRules(rules, ctx), [rules, ctx]);

  const ruleById = useMemo(() => new Map(rules.map((r) => [r.id, r])), [rules]);
  const currentRevId = ctx.currentRevision?.id ?? "";

  const download = (base: string, ext: string, content: string, mime: string) => {
    downloadTextFile(makeFilename(input.project, base, ext), content, mime);
    setStatusMsg(`Downloaded ${base}.${ext}`);
  };

  return (
    <div className="space-y-4">
      <PanelHeader
        title="Design Rule Engine 2.0"
        description="Stage-aware, explainable hardware design rules evaluated from the project state and the Hardware Knowledge Graph."
        actions={
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500">Stage</span>
            <div className="w-44"><Select value={stage} onChange={(v) => setStage(v as RuleStage)} options={RULE_STAGES.filter((s) => s !== "future").map((s) => ({ value: s, label: STAGE_LABEL[s] }))} /></div>
          </div>
        }
      />

      <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
        <Gavel size={14} className="mt-0.5 shrink-0" />
        <span>{RULES_DISCLAIMER}</span>
      </div>

      <div className="flex flex-wrap gap-1 border-b border-greenhouse-100">
        {TABS.map((t) => (
          <button key={t.key} onClick={() => setTab(t.key)} className={`border-b-2 px-3 py-2 text-sm font-medium transition-colors ${tab === t.key ? "border-greenhouse-500 text-greenhouse-700" : "border-transparent text-slate-500 hover:text-slate-700"}`}>{t.label}</button>
        ))}
      </div>

      {tab === "summary" && <RuleSetSummary summary={summary} onSelect={setSelected} />}
      {tab === "results" && <RuleResultTable results={results} onSelect={setSelected} />}
      {tab === "stages" && <StageReadinessRulesPanel results={results} onSelect={setSelected} />}

      {tab === "suppressions" && (
        <SectionCard title="Suppressions" description="Accepted, time-boxed decisions. Suppressions never delete an issue and appear in exports." actions={ruleSuppressions.length > 0 ? <Button variant="amber" onClick={resetRuleSuppressions}><RotateCcw size={14} /> Clear all</Button> : undefined}>
          {ruleSuppressions.length === 0 ? (
            <p className="text-xs text-slate-400">No suppressions. Suppress a failing rule from its detail drawer.</p>
          ) : (
            <ul className="space-y-2">
              {ruleSuppressions.map((s) => {
                const active = isSuppressionActive(s, stage, currentRevId);
                const rule = ruleById.get(s.ruleId);
                return (
                  <li key={s.id} className="rounded-lg border border-greenhouse-100 bg-white p-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-1.5"><span className="font-mono text-[11px] text-slate-500">{rule?.ruleCode ?? s.ruleId}</span><Badge tone={active ? "violet" : "slate"}>{active ? "active" : "inactive"}</Badge></div>
                        <div className="text-xs font-medium text-slate-700">{rule?.title ?? s.ruleId}</div>
                        <div className="text-[11px] text-slate-500">{s.reason || "(no reason)"} · expires: {s.expiresAtStage} · {s.appliesToRevisionId ? "this revision" : "any revision"}{s.acceptedBy ? ` · by ${s.acceptedBy}` : ""}</div>
                      </div>
                      <Button variant="danger" onClick={() => removeRuleSuppression(s.id)}><Trash2 size={12} /></Button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </SectionCard>
      )}

      {tab === "library" && (
        <SectionCard title={`Rule library (${rules.length} rules)`} description="The full Bloomii design-rule set. Rules are evaluated when their stage matches the selected stage.">
          <div className="overflow-x-auto rounded-xl border border-greenhouse-100 bg-white">
            <table className="w-full min-w-[760px] border-collapse text-sm">
              <thead><tr className="border-b border-greenhouse-100 text-left text-xs uppercase tracking-wide text-slate-500"><th className="py-2 pl-3">Rule</th><th className="py-2">Title</th><th className="py-2">Category</th><th className="py-2">Severity</th><th className="py-2">Blocking</th></tr></thead>
              <tbody>
                {rules.map((r) => (
                  <tr key={r.id} className="border-b border-greenhouse-50">
                    <td className="py-1.5 pl-3 font-mono text-[11px] text-slate-500">{r.ruleCode}</td>
                    <td className="py-1.5 pr-3 text-xs text-slate-700">{r.title}</td>
                    <td className="py-1.5 pr-3 text-[11px] text-slate-500">{CATEGORY_LABEL[r.category]}</td>
                    <td className="py-1.5 pr-3"><Badge tone={SEVERITY_TONE[r.defaultSeverity]}>{r.defaultSeverity}</Badge></td>
                    <td className="py-1.5 pr-3 text-[11px] text-slate-500">{r.blockingStage === "none" ? "—" : BLOCKING_STAGE_LABEL[r.blockingStage]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </SectionCard>
      )}

      {tab === "export" && (
        <SectionCard title="Exports" description="Deterministic design-rule artifacts for the selected stage. Passing rules is not compliance or manufacturing readiness.">
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => download("design_rule_report", "md", exportDesignRuleReport(rules, results, summary, ctx), "text/markdown")}><Download size={14} /> design_rule_report.md</Button>
            <Button onClick={() => download("design_rule_results", "csv", exportDesignRuleResultsCsv(results), "text/csv")}><Download size={14} /> design_rule_results.csv</Button>
            <Button onClick={() => download("stage_readiness_blockers", "md", exportStageReadinessBlockers(results), "text/markdown")}><Download size={14} /> stage_readiness_blockers.md</Button>
            <Button onClick={() => download("suppressed_rules", "md", exportSuppressedRules(results, ruleSuppressions, rules), "text/markdown")}><Download size={14} /> suppressed_rules.md</Button>
            <Button onClick={() => download("pcb_blockers", "md", exportPcbBlockers(results), "text/markdown")}><Download size={14} /> pcb_blockers.md</Button>
            <Button onClick={() => download("pilot_blockers", "md", exportPilotBlockers(results), "text/markdown")}><Download size={14} /> pilot_blockers.md</Button>
          </div>
        </SectionCard>
      )}

      {statusMsg && <p className="text-xs text-greenhouse-700">{statusMsg}</p>}

      {selected && <RuleDetailDrawer result={selected} rule={ruleById.get(selected.ruleId)} index={ctx.index} onClose={() => setSelected(null)} onSuppress={(r) => { setSuppressing(r); }} />}
      {suppressing && <RuleSuppressionDialog result={suppressing} currentRevisionId={currentRevId} onClose={() => { setSuppressing(null); setSelected(null); }} />}
    </div>
  );
}
