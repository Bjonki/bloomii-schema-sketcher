import { nowIso } from "@/data/ids";
import type { CockpitInput } from "@/lib/cockpit";
import { computeCockpit, type EngineeringBlocker, type CockpitTopRisk } from "@/lib/cockpit";
import { buildGraphIndex, buildHardwareKnowledgeGraph, computeGraphSummary, getGraphHealthIssues, type GraphNode } from "@/lib/graph";
import { NODE_SECTION } from "@/lib/graph";
import { buildDefaultBloomiiRules, buildRuleContext, evaluateRules, type RuleResult, type RuleStage, type RuleSuppression } from "@/lib/rules";
import { detectStaleArtifacts } from "@/lib/impact";
import { currentRevision } from "@/lib/revisions";
import type { ArtifactRef, IntelligenceState, SharedSeverity } from "./intelligenceTypes";

// ---------- artifact refs ----------

export function graphNodeToArtifactRef(node: GraphNode, revisionId: string): ArtifactRef {
  return { artifactType: node.nodeType, artifactId: node.id, label: node.label, sourceModule: node.sourceModule, path: NODE_SECTION[node.nodeType], revisionId };
}

export function ruleResultToArtifactRef(r: RuleResult, section: string, revisionId: string): ArtifactRef {
  return { artifactType: r.category, artifactId: r.ruleCode, label: r.title, sourceModule: "design_rules", path: section, revisionId };
}

function blockerToRef(b: EngineeringBlocker, revisionId: string): ArtifactRef {
  return { artifactType: b.category, artifactId: b.id, label: b.message, sourceModule: b.title, path: b.section, revisionId };
}

function riskToRef(r: CockpitTopRisk, revisionId: string): ArtifactRef {
  return { artifactType: "risk", artifactId: r.id, label: r.title, sourceModule: r.source, path: r.source === "FMEA" ? "fmea" : "validation", revisionId };
}

/** Normalise a module-specific severity string into the shared severity model. */
export function toSharedSeverity(s: string): SharedSeverity {
  if (s === "critical") return "critical";
  if (s === "error" || s === "high") return "error";
  if (s === "warning" || s === "medium") return "warning";
  return "info";
}

// ---------- change signature (for memoisation) ----------

export function computeChangeSignature(input: CockpitInput, stage: RuleStage, suppressions: RuleSuppression[]): string {
  const p = input.project;
  const rev = currentRevision(input.revisions, input.currentRevisionId);
  return [
    stage,
    p.revision,
    p.updatedAt ?? "",
    rev?.id ?? "",
    rev?.releaseNotes.length ?? 0,
    p.blocks.length,
    p.nets.length,
    p.bom.length,
    p.pinMap.length,
    p.testPoints.length,
    input.fmeaItems.length,
    input.hardwareChanges.length,
    input.telemetryContract.telemetryFields.length,
    input.pcbConstraints.length,
    input.mechanicalConstraints.length,
    input.dataQualityRules.length,
    input.expertFeedbackItems.length,
    input.testPlan.testCases.length,
    input.prototypeDevices.length,
    input.componentMappings.filter((m) => m.selectedEntryId || m.manualOverride?.trim()).length,
    suppressions.length,
    // change verification state affects staleness
    input.hardwareChanges.filter((c) => c.verificationStatus === "not_verified" || c.verificationStatus === "failed").length,
  ].join("|");
}

// ---------- main ----------

/** Rebuild the full intelligence state from project data. Deterministic. */
export function computeIntelligenceState(input: CockpitInput, stage: RuleStage = "expert_review", suppressions: RuleSuppression[] = []): IntelligenceState {
  const t0 = typeof performance !== "undefined" ? performance.now() : Date.now();

  const rev = currentRevision(input.revisions, input.currentRevisionId);
  const revisionId = rev?.id ?? "";

  const graph = buildHardwareKnowledgeGraph(input);
  const index = buildGraphIndex(graph);
  const graphHealthIssues = getGraphHealthIssues(index, graph, { hardExclusions: input.project.hardExclusions });
  const graphSummary = computeGraphSummary(graph, index, graphHealthIssues);

  const { results: ruleResults, summary: ruleSummary } = evaluateRules(buildDefaultBloomiiRules(), buildRuleContext(input, stage, suppressions));

  const readiness = computeCockpit(input);
  const staleArtifacts = detectStaleArtifacts(input);

  const topBlockers = readiness.blockers.slice(0, 10).map((b) => blockerToRef(b, revisionId));
  const topRisks = readiness.topRisks.slice(0, 6).map((r) => riskToRef(r, revisionId));
  const suggestedActions = readiness.nextActions.map((a) => a.title);

  const t1 = typeof performance !== "undefined" ? performance.now() : Date.now();
  const warnings: string[] = [];
  const criticalHealth = graphHealthIssues.filter((i) => i.severity === "critical" || i.severity === "error").length;
  if (criticalHealth > 0) warnings.push(`${criticalHealth} critical/error graph health issue(s).`);
  if (ruleSummary.fail > 0) warnings.push(`${ruleSummary.fail} failing design rule(s).`);
  if (staleArtifacts.length > 0) warnings.push(`${staleArtifacts.length} stale artifact(s).`);
  if (!rev) warnings.push("No current revision.");

  return {
    graph,
    index,
    graphSummary,
    graphHealthIssues,
    ruleResults,
    ruleSummary,
    readiness,
    staleArtifacts,
    topBlockers,
    topRisks,
    suggestedActions,
    lastUpdatedAt: nowIso(),
    currentRevisionId: revisionId,
    stats: {
      graphNodeCount: graph.nodes.length,
      graphEdgeCount: graph.edges.length,
      ruleEvaluationCount: ruleResults.length,
      evaluationMs: Math.round((t1 - t0) * 100) / 100,
      staleCount: staleArtifacts.length,
      healthIssueCount: graphHealthIssues.length,
      lastRebuild: nowIso(),
      warnings,
    },
  };
}
