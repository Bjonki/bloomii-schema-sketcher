import { genId, nowIso } from "@/data/ids";
import {
  EXPIRY_TIMELINE,
  STAGE_TIMELINE,
  type DesignRule,
  type RuleResult,
  type RuleStage,
  type RuleSuppression,
} from "./ruleTypes";

export function newSuppression(patch: Partial<RuleSuppression> & { ruleId: string }): RuleSuppression {
  return {
    id: genId("supp"),
    ruleId: patch.ruleId,
    affectedNodeIds: patch.affectedNodeIds ?? [],
    reason: patch.reason ?? "",
    acceptedBy: patch.acceptedBy ?? "",
    appliesToRevisionId: patch.appliesToRevisionId ?? "",
    expiresAtStage: patch.expiresAtStage ?? "never",
    createdAt: nowIso(),
    notes: patch.notes ?? "",
  };
}

/** A suppression is active for the current revision + stage. */
export function isSuppressionActive(supp: RuleSuppression, currentStage: RuleStage, currentRevisionId: string | undefined): boolean {
  if (supp.appliesToRevisionId && supp.appliesToRevisionId !== currentRevisionId) return false;
  if (supp.expiresAtStage === "never") return true;
  return STAGE_TIMELINE[currentStage] < EXPIRY_TIMELINE[supp.expiresAtStage];
}

/** Find an active suppression that applies to a rule's failing result. */
export function findActiveSuppression(
  rule: DesignRule,
  affectedNodeIds: string[],
  suppressions: RuleSuppression[],
  currentStage: RuleStage,
  currentRevisionId: string | undefined,
): RuleSuppression | undefined {
  return suppressions.find((s) => {
    if (s.ruleId !== rule.id) return false;
    if (!isSuppressionActive(s, currentStage, currentRevisionId)) return false;
    if (s.affectedNodeIds.length === 0) return true;
    // If scoped to nodes, require overlap with the current result.
    return s.affectedNodeIds.some((id) => affectedNodeIds.includes(id));
  });
}

/** Suppressions that are stored but no longer active (expired / other revision). */
export function inactiveSuppressions(suppressions: RuleSuppression[], currentStage: RuleStage, currentRevisionId: string | undefined): RuleSuppression[] {
  return suppressions.filter((s) => !isSuppressionActive(s, currentStage, currentRevisionId));
}

/** Suppressions that produced a suppressed result this run. */
export function usedSuppressionIds(results: RuleResult[]): Set<string> {
  return new Set(results.filter((r) => r.status === "suppressed" && r.suppressionId).map((r) => r.suppressionId as string));
}
