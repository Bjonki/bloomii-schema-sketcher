import type { CockpitInput } from "@/lib/cockpit";
import { degree } from "@/lib/graph";
import { blockersForStage, type BlockingStage, type RuleResult, type RuleStage, type RuleSuppression } from "@/lib/rules";
import { computeChangeSignature, computeIntelligenceState, graphNodeToArtifactRef } from "./intelligenceEngine";
import type { ArtifactRef, IntelligenceDelta, IntelligenceState } from "./intelligenceTypes";

// ---------- memoisation ----------

let cache: { sig: string; state: IntelligenceState } | null = null;

/** Memoised intelligence-state build. Recomputes only when the change signature differs. */
export function getIntelligenceState(input: CockpitInput, stage: RuleStage = "expert_review", suppressions: RuleSuppression[] = []): IntelligenceState {
  const sig = computeChangeSignature(input, stage, suppressions);
  if (cache && cache.sig === sig) return cache.state;
  const state = computeIntelligenceState(input, stage, suppressions);
  cache = { sig, state };
  return state;
}

export function clearIntelligenceCache(): void {
  cache = null;
}

// ---------- delta ----------

export function diffIntelligence(prev: IntelligenceState | null, next: IntelligenceState): IntelligenceDelta {
  const prevBlockers = new Set((prev?.topBlockers ?? []).map((b) => b.artifactId));
  const nextBlockers = new Set(next.topBlockers.map((b) => b.artifactId));
  const prevStale = new Set((prev?.staleArtifacts ?? []).map((s) => s.artifactId));
  const nextStale = next.staleArtifacts.map((s) => s.artifactId);

  const newBlockers = next.topBlockers.filter((b) => !prevBlockers.has(b.artifactId)).map((b) => b.label);
  const resolvedBlockers = [...prevBlockers].filter((id) => !nextBlockers.has(id));
  const newStale = nextStale.filter((id) => !prevStale.has(id));

  return {
    changed: !prev || prev.lastUpdatedAt !== next.lastUpdatedAt,
    newBlockers,
    resolvedBlockers,
    newStale,
    blockerCountDelta: next.topBlockers.length - (prev?.topBlockers.length ?? 0),
    staleCountDelta: next.staleArtifacts.length - (prev?.staleArtifacts.length ?? 0),
    previousUpdatedAt: prev?.lastUpdatedAt ?? null,
  };
}

// ---------- selectors ----------

export function selectStageBlockers(state: IntelligenceState, stage: BlockingStage): RuleResult[] {
  return blockersForStage(state.ruleResults, stage);
}

export function selectFailingRules(state: IntelligenceState): RuleResult[] {
  return state.ruleResults.filter((r) => r.status === "fail");
}

/** Graph nodes involved in failing rules or health issues, ranked by connectedness. */
export function selectImpactSensitiveArtifacts(state: IntelligenceState, limit = 8): ArtifactRef[] {
  const ids = new Set<string>();
  for (const r of selectFailingRules(state)) r.affectedNodeIds.forEach((id) => ids.add(id));
  for (const h of state.graphHealthIssues) h.nodeIds.forEach((id) => ids.add(id));
  const nodes = [...ids].map((id) => state.index.nodesById.get(id)).filter((n) => !!n);
  return nodes
    .map((n) => ({ node: n!, deg: degree(state.index, n!.id) }))
    .sort((a, b) => b.deg - a.deg)
    .slice(0, limit)
    .map(({ node }) => graphNodeToArtifactRef(node, state.currentRevisionId));
}

export function selectTopNextAction(state: IntelligenceState): string | null {
  return state.readiness.nextActions[0]?.title ?? state.suggestedActions[0] ?? null;
}
