import { OVERALL_CATEGORY_IDS, STATUS_LABEL } from "@/lib/cockpit";
import { BLOCKING_STAGES, BLOCKING_STAGE_LABEL } from "@/lib/rules";
import { INTELLIGENCE_DISCLAIMER, type IntelligenceState } from "./intelligenceTypes";
import { selectImpactSensitiveArtifacts, selectStageBlockers } from "./intelligenceSelectors";

export function exportIntelligenceSummaryMarkdown(state: IntelligenceState): string {
  const L: string[] = [];
  L.push("# Bloomii Hardware Intelligence Summary");
  L.push("");
  L.push(`> ${INTELLIGENCE_DISCLAIMER}`);
  L.push("");
  L.push(`_Generated ${state.lastUpdatedAt}._`);
  L.push("");

  const rev = state.readiness.revision;
  L.push("## Current revision");
  L.push(`- ${rev.revisionCode} — ${rev.name} (${rev.status})`);
  L.push(`- Snapshot: ${rev.hasSnapshot ? "yes" : "no"} · Release notes: ${rev.hasReleaseNotes ? "yes" : "no"} · Open changes: ${rev.openChanges}`);
  L.push("");

  L.push("## Graph summary");
  L.push(`- ${state.graphSummary.totalNodes} nodes, ${state.graphSummary.totalEdges} edges, ${state.graphSummary.orphanCount} orphan(s).`);
  L.push(`- ${state.graphHealthIssues.length} graph health issue(s) (${state.graphSummary.criticalIssues} critical/error).`);
  L.push("");

  L.push("## Rule summary");
  L.push(`- ${state.ruleSummary.totalRules} rules evaluated: ${state.ruleSummary.pass} pass, ${state.ruleSummary.fail} fail, ${state.ruleSummary.warning} warning, ${state.ruleSummary.suppressed} suppressed.`);
  L.push("");

  L.push("## Readiness by stage");
  for (const id of OVERALL_CATEGORY_IDS) {
    const c = state.readiness.byId[id];
    L.push(`- ${c.title}: ${STATUS_LABEL[c.status]} (${c.score}%)`);
  }
  L.push("");

  L.push("## Stage blockers");
  for (const s of BLOCKING_STAGES) {
    if (s === "none") continue;
    const items = selectStageBlockers(state, s);
    if (items.length === 0) continue;
    L.push(`### ${BLOCKING_STAGE_LABEL[s]} (${items.length})`);
    for (const r of items) L.push(`- ${r.ruleCode} [${r.severity}]: ${r.message}`);
  }
  if (BLOCKING_STAGES.every((s) => s === "none" || selectStageBlockers(state, s).length === 0)) L.push("- No stage blockers.");
  L.push("");

  L.push("## Top risks");
  if (state.topRisks.length === 0) L.push("- None recorded.");
  for (const r of state.topRisks) L.push(`- (${r.sourceModule}) ${r.label}`);
  L.push("");

  L.push("## Impact-sensitive artifacts");
  const sensitive = selectImpactSensitiveArtifacts(state);
  if (sensitive.length === 0) L.push("- None flagged.");
  for (const a of sensitive) L.push(`- ${a.label} (${a.artifactType}) — in ${a.path}`);
  L.push("");

  L.push("## Stale artifacts");
  if (state.staleArtifacts.length === 0) L.push("- None.");
  for (const s of state.staleArtifacts) L.push(`- ${s.title} [${s.severity}] → ${s.recommendedAction} (${s.staleReason})`);
  L.push("");

  L.push("## Suggested next actions");
  if (state.suggestedActions.length === 0) L.push("- None.");
  for (const a of state.suggestedActions.slice(0, 10)) L.push(`- ${a}`);
  L.push("");

  L.push("_Bloomii is NOT manufacturing-ready. This is an engineering-intelligence estimate for planning only._");
  return L.join("\n");
}
