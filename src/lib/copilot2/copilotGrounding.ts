import type { CockpitInput } from "@/lib/cockpit";
import { computeCockpit } from "@/lib/cockpit";
import { buildGraphIndex, buildHardwareKnowledgeGraph, type GraphNode } from "@/lib/graph";
import { buildDefaultBloomiiRules, buildRuleContext, evaluateRules, type RuleResult, type RuleStage, type RuleSuppression } from "@/lib/rules";
import { buildImpactContext, buildPredefinedScenarios } from "@/lib/impact";
import { computeCoverageSummary, computeAllGaps, buildDefaultBloomiiRequirements, type CoverageSummaryResult } from "@/lib/traceability";
import { summarizeFeedback, type FeedbackSummary } from "@/lib/expertReview";
import { sortByRpn, type FmeaItem } from "@/lib/fmea";
import { currentRevision } from "@/lib/revisions";
import type { CopilotContext, Grounding, GroundingSourceType } from "./copilotTypes";

/** Build the immutable grounding context from the aggregated project state. */
export function buildCopilotContext(input: CockpitInput, stage: RuleStage, suppressions: RuleSuppression[] = []): CopilotContext {
  const graph = buildHardwareKnowledgeGraph(input);
  const index = buildGraphIndex(graph);
  const ruleResults = evaluateRules(buildDefaultBloomiiRules(), buildRuleContext(input, stage, suppressions)).results;
  const cockpit = computeCockpit(input);
  const impactCtx = buildImpactContext(input, stage, suppressions);
  const predefinedScenarios = buildPredefinedScenarios(index);
  return {
    input,
    graph,
    index,
    ruleResults,
    cockpit,
    impactCtx,
    predefinedScenarios,
    currentRevision: currentRevision(input.revisions, input.currentRevisionId),
    currentStage: stage,
  };
}

// ---------- accessors ----------

export function failingRules(ctx: CopilotContext): RuleResult[] {
  return ctx.ruleResults.filter((r) => r.status === "fail");
}

export function criticalRuleFails(ctx: CopilotContext): RuleResult[] {
  return failingRules(ctx).filter((r) => r.severity === "critical" || r.severity === "error");
}

export function topFmeaRisks(ctx: CopilotContext, n = 5): FmeaItem[] {
  return sortByRpn(ctx.input.fmeaItems).filter((f) => f.criticality === "critical" || f.criticality === "high").slice(0, n);
}

export function traceSummary(ctx: CopilotContext): CoverageSummaryResult {
  const reqs = ctx.input.traceabilityRequirements.length ? ctx.input.traceabilityRequirements : buildDefaultBloomiiRequirements();
  return computeCoverageSummary(reqs, { project: ctx.input.project, telemetryContract: ctx.input.telemetryContract, testPlan: ctx.input.testPlan, pcbConstraints: ctx.input.pcbConstraints }, ctx.input.traceabilityLinks);
}

export function traceGapCount(ctx: CopilotContext): number {
  const reqs = ctx.input.traceabilityRequirements.length ? ctx.input.traceabilityRequirements : buildDefaultBloomiiRequirements();
  return computeAllGaps(reqs, { project: ctx.input.project, telemetryContract: ctx.input.telemetryContract, testPlan: ctx.input.testPlan, pcbConstraints: ctx.input.pcbConstraints }, ctx.input.traceabilityLinks).length;
}

export function feedback(ctx: CopilotContext): FeedbackSummary {
  return summarizeFeedback(ctx.input.expertFeedbackItems, ctx.input.expertActions);
}

export function nodesByKeyword(ctx: CopilotContext, kw: string[], types?: string[]): GraphNode[] {
  return ctx.graph.nodes.filter((n) => (!types || types.includes(n.nodeType)) && kw.some((k) => `${n.sourceId} ${n.label} ${n.title}`.toLowerCase().includes(k)));
}

// ---------- grounding factories ----------

export function g(sourceType: GroundingSourceType, sourceId: string, label: string, summary: string): Grounding {
  return { sourceType, sourceId, label, summary };
}

export function groundRevision(ctx: CopilotContext): Grounding | null {
  const r = ctx.currentRevision;
  if (!r) return null;
  return g("revision", r.id, r.revisionCode, `${r.name} — status ${r.status}, release notes ${r.releaseNotes.trim() ? "present" : "missing"}.`);
}

export function groundReadiness(ctx: CopilotContext): Grounding {
  const o = ctx.cockpit.overallExpertReview;
  return g("readiness", "overall", "Execution readiness", `${o.status} for expert review (${o.score}%).`);
}

export function groundRule(r: RuleResult): Grounding {
  return g("design_rule", r.ruleCode, r.ruleCode, `${r.message} [${r.severity}]`);
}

export function groundFmea(f: FmeaItem): Grounding {
  return g("fmea_item", f.fmeaCode, f.fmeaCode, `${f.failureMode} (RPN ${f.rpn}, ${f.criticality}).`);
}
