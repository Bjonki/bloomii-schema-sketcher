import { useCallback, useMemo, useState } from "react";
import { BrainCircuit, Download, CircleCheck, Inbox as InboxIcon, Loader2 } from "lucide-react";
import { PanelHeader, Card, SectionCard, Badge, Button, type Tone } from "@/components/ui";
import { useProjectStore } from "@/store/useProjectStore";
import { downloadTextFile } from "@/lib/export/exportTypes";
import { validateProject } from "@/lib/validation";
import {
  AiReasoningClient,
  KIND_LABELS,
  PROPOSAL_TYPE_LABELS,
  type ReasoningKind,
  type ReasoningProposal,
  type ReasoningResult,
} from "@/lib/aiReasoning";
import { RuleExplanationPanel } from "./RuleExplanationPanel";
import { FmeaSuggestionPanel } from "./FmeaSuggestionPanel";
import { TestGapSuggestions } from "./TestGapSuggestions";
import { ImpactNarrativePanel } from "./ImpactNarrativePanel";
import { ReasoningResultBody } from "./RuleExplanationPanel";

type Tab = "explain" | "fmea" | "tests" | "impact" | "pcb" | "inbox";

const SEV_TONE: Record<string, Tone> = { critical: "red", major: "orange", warning: "amber", info: "blue" };

/**
 * AI-Enhanced Engineering Reasoning Layer. Uses Azure AI to explain and enrich
 * the deterministic systems (rules, FMEA, impact, tests). Suggestions are
 * proposals only — approved in the Inbox and applied to the local project.
 */
export function AiEngineeringReasoningPage() {
  const cloudConfig = useProjectStore((s) => s.cloudConfig);
  const project = useProjectStore((s) => s.project);
  const fmeaItems = useProjectStore((s) => s.fmeaItems);
  const testPlan = useProjectStore((s) => s.testPlan);
  const componentMappings = useProjectStore((s) => s.componentMappings);
  const pcbConstraints = useProjectStore((s) => s.pcbConstraints);
  const traceabilityRequirements = useProjectStore((s) => s.traceabilityRequirements);
  const calibrationProcedures = useProjectStore((s) => s.calibrationProcedures);
  const expertFeedbackItems = useProjectStore((s) => s.expertFeedbackItems);
  const currentRevisionId = useProjectStore((s) => s.currentRevisionId);

  const addFmeaItem = useProjectStore((s) => s.addFmeaItem);
  const addTestCaseWith = useProjectStore((s) => s.addTestCaseWith);
  const addChangeRequest = useProjectStore((s) => s.addChangeRequest);
  const patchProject = useProjectStore((s) => s.patchProject);

  const client = useMemo(() => new AiReasoningClient({ config: cloudConfig }), [cloudConfig]);
  const enabled = cloudConfig.enabled && cloudConfig.backendUrl.trim().length > 0;

  const [tab, setTab] = useState<Tab>("explain");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<Partial<Record<ReasoningKind, ReasoningResult>>>({});
  const [inbox, setInbox] = useState<ReasoningProposal[]>([]);
  const [appliedIds, setAppliedIds] = useState<string[]>([]);
  const [rejectedIds, setRejectedIds] = useState<string[]>([]);
  const [toast, setToast] = useState<string | null>(null);

  const flash = (m: string) => {
    setToast(m);
    setTimeout(() => setToast(null), 3500);
  };

  const ruleFailures = useMemo(
    () =>
      validateProject(project)
        .filter((r) => r.severity === "critical" || r.severity === "error" || r.severity === "warning")
        .map((r) => ({ id: r.id, severity: r.severity, message: r.message, blockIds: r.relatedBlockIds })),
    [project],
  );

  const projectContext = useMemo(
    () => ({
      architecture: project.blocks.map((b) => ({ name: b.name })),
      blocks: project.blocks.map((b) => ({ name: b.name })),
      fmeaTopRisks: [...fmeaItems].sort((a, b) => b.rpn - a.rpn).slice(0, 8).map((f) => ({
        code: f.fmeaCode,
        failureMode: f.failureMode,
        criticality: f.criticality,
        hasTest: f.linkedTestCaseIds.length > 0,
      })),
      fmea: { criticalOpen: fmeaItems.filter((f) => f.criticality === "critical" && f.mitigationStatus !== "implemented" && f.mitigationStatus !== "verified").length },
      requirements: traceabilityRequirements.map((r) => ({ code: r.requirementCode, status: r.status })),
      testPlan: { weakCases: testPlan.testCases.filter((t) => t.priority === "must" && t.status !== "passed").map((t) => ({ title: t.title })) },
      sensorQuality: calibrationProcedures.map((p) => ({ name: p.title, hasTest: p.relatedTestCaseIds.length > 0 })),
      knownRules: [] as { ruleId: string }[],
      expertFeedback: expertFeedbackItems.map((f) => ({ text: `${f.title} ${f.summary}` })),
      componentMapping: { unmappedCritical: componentMappings.filter((m) => !m.selectedEntryId && !(m.manualOverride && m.manualOverride.trim())).map((m) => m.blockId) },
      pcbConstraints: {
        criticalCount: pcbConstraints.filter((c) => c.severity === "critical" && c.status !== "accepted").length,
        missing: (["rf_antenna", "sensor_placement", "analog", "connector", "debug", "test_points"] as const).filter((r) => !pcbConstraints.some((c) => c.category === r)),
      },
      ruleResults: ruleFailures.filter((r) => r.severity === "critical" || r.severity === "error").map((r) => ({ ruleId: r.id, severity: r.severity, message: r.message })),
    }),
    [project.blocks, fmeaItems, traceabilityRequirements, testPlan.testCases, calibrationProcedures, expertFeedbackItems, componentMappings, pcbConstraints, ruleFailures],
  );

  const mergeProposals = (result: ReasoningResult) => {
    setInbox((prev) => {
      const ids = new Set(prev.map((p) => p.id));
      return [...prev, ...result.proposals.filter((p) => !ids.has(p.id) && p.proposalType && p.title !== "No proposed change")];
    });
  };

  const run = useCallback(
    async (kind: ReasoningKind, call: () => ReturnType<AiReasoningClient["explainRule"]>) => {
      if (cloudConfig.costWarningEnabled) {
        const proceed = window.confirm("Run AI reasoning? This may use paid Azure OpenAI / Foundry tokens.");
        if (!proceed) return;
      }
      setLoading(true);
      setError(null);
      const res = await call();
      setLoading(false);
      if (res.ok) {
        setResults((prev) => ({ ...prev, [kind]: res.value }));
        mergeProposals(res.value);
      } else setError(res.error.message);
    },
    [cloudConfig.costWarningEnabled],
  );

  const explainRule = (rule: { id: string; severity: string; message: string; blockIds?: string[] }) =>
    run("rule_explanation", () => client.explainRule({ projectId: project.id, revisionId: project.revision, projectContext, input: { ruleResult: { ruleId: rule.id, severity: rule.severity, message: rule.message, blockIds: rule.blockIds ?? [] } } }));

  const enrichFmea = () => run("fmea_enrichment", () => client.enrichFmea({ projectId: project.id, revisionId: project.revision, projectContext }));
  const findTestGaps = () => run("test_gaps", () => client.testGaps({ projectId: project.id, revisionId: project.revision, projectContext }));
  const pcbBlockers = () => run("pcb_blockers", () => client.pcbBlockers({ projectId: project.id, revisionId: project.revision, projectContext }));
  const summarizeImpact = (changeDescription: string) =>
    run("impact_narrative", () => client.summarizeImpact({ projectId: project.id, revisionId: project.revision, query: changeDescription, projectContext, input: { impactResult: { changeDescription } } }));

  // ---- Suggestions Inbox: apply proposals to the local project --------------
  const applyProposal = useCallback(
    (p: ReasoningProposal) => {
      const payload = p.payload;
      const str = (k: string, fb = "") => (typeof payload[k] === "string" ? (payload[k] as string) : fb);
      const cites = p.sourceCitations.map((c) => (c.page != null ? `p.${c.page}` : c.filename || "src")).join(", ");
      const provenance = `AI reasoning proposal${cites ? ` (grounded in ${cites})` : ""}.`;

      switch (p.proposalType) {
        case "design_rule":
          patchProject({ notes: `${project.notes ?? ""}\n\n[AI design rule] ${p.title} — ${str("evaluatorDescription", p.description)} (stage ${str("stage", p.dueStage)}, ${str("severity", p.severity)}). ${provenance}`.trim() });
          break;
        case "fmea_item":
          addFmeaItem({ failureMode: str("failureMode", p.title), effect: str("effect", p.description), notes: provenance });
          break;
        case "test_case": {
          const phaseId = testPlan.testPhases[0]?.id ?? "phase_module";
          addTestCaseWith(phaseId, { title: str("title", p.title), purpose: str("purpose", p.description), notes: provenance });
          break;
        }
        case "mitigation":
          patchProject({ notes: `${project.notes ?? ""}\n\n[AI mitigation] ${p.title} — ${str("note", p.description)}. ${provenance}`.trim() });
          break;
        case "change_request":
          addChangeRequest(currentRevisionId, { title: str("title", p.title), description: `${str("description", p.description)}\n${provenance}` });
          break;
      }
      setAppliedIds((ids) => [...ids, p.id]);
      flash(`Applied: ${p.title}`);
    },
    [addFmeaItem, addTestCaseWith, addChangeRequest, patchProject, currentRevisionId, project.notes, testPlan.testPhases],
  );

  // ---- Exports --------------------------------------------------------------
  const resultToMarkdown = (r: ReasoningResult): string => {
    const lines = [`# ${KIND_LABELS[r.kind]}`, "", r.summary, ""];
    if (r.suppressionReasonable != null) lines.push(`**Suppression reasonable:** ${r.suppressionReasonable ? "yes (with rationale)" : "no"}`, "");
    for (const s of r.sections) {
      lines.push(`## ${s.title}`, "");
      if (s.body) lines.push(s.body, "");
      for (const it of s.items) lines.push(`- ${it}`);
      lines.push("");
    }
    if (r.sourceCitations.length) {
      lines.push("## Evidence", "");
      r.sourceCitations.forEach((c, i) => lines.push(`${i + 1}. ${c.filename || c.ref}${c.page != null ? ` p.${c.page}` : ""}`));
      lines.push("");
    }
    if (r.assumptions.length) {
      lines.push("## Unsupported assumptions", "", ...r.assumptions.map((a) => `- ${a}`), "");
    }
    lines.push(`_${r.disclaimer}_`);
    return lines.join("\n");
  };

  const exportResult = (kind: ReasoningKind, filename: string) => {
    const r = results[kind];
    if (r) downloadTextFile(filename, resultToMarkdown(r), "text/markdown");
    else flash("Run this analysis first.");
  };

  const TABS: { id: Tab; label: string }[] = [
    { id: "explain", label: "Explain Rule" },
    { id: "fmea", label: "Enrich FMEA" },
    { id: "tests", label: "Find Missing Tests" },
    { id: "impact", label: "Summarize Impact" },
    { id: "pcb", label: "PCB Blockers" },
    { id: "inbox", label: `Suggestions Inbox (${inbox.filter((p) => !appliedIds.includes(p.id) && !rejectedIds.includes(p.id)).length})` },
  ];

  return (
    <div className="space-y-4">
      <PanelHeader
        title="AI Engineering Reasoning"
        description="Azure AI explains and enriches the deterministic engineering systems (rules, FMEA, impact, tests). It never overrides critical rules or claims manufacturing readiness — every suggestion is a proposal you approve."
        actions={<Badge tone={enabled ? "green" : "slate"}><BrainCircuit size={13} /> {enabled ? "Cloud on" : "Local-first (offline)"}</Badge>}
      />

      {!enabled && (
        <Card className="border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
          This layer needs the Azure cloud backbone. Enable cloud and set a backend URL in the <strong>Cloud</strong> settings page.
        </Card>
      )}

      {toast && <div className="flex items-center gap-2 rounded-lg border border-greenhouse-200 bg-greenhouse-50 px-3 py-2 text-sm text-greenhouse-800"><CircleCheck size={15} /> {toast}</div>}
      {error && <Card className="border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</Card>}

      <div className="flex flex-wrap gap-1.5">
        {TABS.map((t) => (
          <button key={t.id} onClick={() => setTab(t.id)} className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${tab === t.id ? "border-greenhouse-300 bg-greenhouse-50 text-greenhouse-800" : "border-greenhouse-100 bg-white text-slate-600 hover:bg-greenhouse-50"}`}>
            {t.label}
          </button>
        ))}
      </div>

      {tab === "explain" && (
        <>
          <div className="flex justify-end"><Button variant="ghost" onClick={() => exportResult("rule_explanation", "ai_rule_explanation.md")}><Download size={14} /> Export</Button></div>
          <RuleExplanationPanel rules={ruleFailures} result={results.rule_explanation ?? null} loading={loading} onExplain={explainRule} />
        </>
      )}
      {tab === "fmea" && (
        <>
          <div className="flex justify-end"><Button variant="ghost" onClick={() => exportResult("fmea_enrichment", "ai_fmea_suggestions.md")}><Download size={14} /> Export</Button></div>
          <FmeaSuggestionPanel result={results.fmea_enrichment ?? null} loading={loading} onRun={enrichFmea} />
        </>
      )}
      {tab === "tests" && (
        <>
          <div className="flex justify-end"><Button variant="ghost" onClick={() => exportResult("test_gaps", "ai_test_gap_analysis.md")}><Download size={14} /> Export</Button></div>
          <TestGapSuggestions result={results.test_gaps ?? null} loading={loading} onRun={findTestGaps} />
        </>
      )}
      {tab === "impact" && (
        <>
          <div className="flex justify-end"><Button variant="ghost" onClick={() => exportResult("impact_narrative", "ai_impact_summary.md")}><Download size={14} /> Export</Button></div>
          <ImpactNarrativePanel result={results.impact_narrative ?? null} loading={loading} onRun={summarizeImpact} />
        </>
      )}
      {tab === "pcb" && (
        <div className="space-y-4">
          <SectionCard title="PCB blocker explainer" description="Top blockers to resolve before PCB layout, drawn from rules, FMEA, component mapping and PCB constraints." actions={<Button variant="ghost" onClick={() => exportResult("pcb_blockers", "pcb_blocker_explanation.md")}><Download size={14} /> Export</Button>}>
            <Button variant="primary" onClick={pcbBlockers} disabled={loading}>{loading ? <Loader2 size={14} className="animate-spin" /> : <BrainCircuit size={14} />} Explain blockers</Button>
          </SectionCard>
          {results.pcb_blockers && <Card className="p-4"><ReasoningResultBody result={results.pcb_blockers} /></Card>}
        </div>
      )}

      {tab === "inbox" && (
        <SectionCard title="Suggestions Inbox" description="All AI proposals across tabs. Approve to create a local record; nothing is applied automatically.">
          {inbox.length === 0 ? (
            <p className="flex items-center gap-1.5 text-sm text-slate-500"><InboxIcon size={15} /> No suggestions yet. Run an analysis in another tab.</p>
          ) : (
            <div className="space-y-2">
              {inbox.map((p) => {
                const applied = appliedIds.includes(p.id);
                const rejected = rejectedIds.includes(p.id);
                return (
                  <Card key={p.id} className={`p-3 ${applied ? "border-greenhouse-200 bg-greenhouse-50/40" : rejected ? "opacity-50" : ""}`}>
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="mb-1 flex flex-wrap items-center gap-1.5">
                          <Badge tone="violet">{PROPOSAL_TYPE_LABELS[p.proposalType]}</Badge>
                          {p.targetModule && <Badge tone="slate">{p.targetModule}</Badge>}
                          <Badge tone={SEV_TONE[p.severity] ?? "slate"}>{p.severity}</Badge>
                          <Badge tone={p.confidence === "high" ? "green" : p.confidence === "medium" ? "blue" : "amber"}>{p.confidence}</Badge>
                        </div>
                        <p className="text-sm font-medium text-slate-800">{p.title}</p>
                        {p.description && <p className="mt-0.5 text-xs text-slate-600">{p.description}</p>}
                        {p.rationale && <p className="mt-0.5 text-[11px] text-slate-500">{p.rationale}</p>}
                        {p.sourceCitations.length > 0 && (
                          <div className="mt-1 flex flex-wrap gap-1">{p.sourceCitations.map((c, i) => <Badge key={i} tone="blue">{c.filename || c.ref}{c.page != null ? ` p.${c.page}` : ""}</Badge>)}</div>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Button variant="primary" onClick={() => applyProposal(p)} disabled={applied || rejected}>{applied ? "Applied" : "Approve"}</Button>
                        <Button variant="ghost" onClick={() => setRejectedIds((ids) => [...ids, p.id])} disabled={applied || rejected}>Reject</Button>
                      </div>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </SectionCard>
      )}
    </div>
  );
}
