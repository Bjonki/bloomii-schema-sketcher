import { nowIso } from "@/data/ids";
import {
  BLOCKING_STAGES,
  BLOCKING_TIMELINE,
  STAGE_TIMELINE,
  type BlockingStage,
  type DesignRule,
  type RuleContext,
  type RuleResult,
  type RuleSeverity,
  type RuleStatus,
} from "./ruleTypes";
import { EVALUATORS } from "./ruleEvaluators";
import { findActiveSuppression } from "./ruleSuppressions";

const SEVERITY_RANK: Record<RuleSeverity, number> = { critical: 0, error: 1, warning: 2, info: 3 };
const STATUS_RANK: Record<RuleStatus, number> = { fail: 0, warning: 1, suppressed: 2, not_applicable: 3, pass: 4 };

export interface RuleSummary {
  totalRules: number;
  pass: number;
  fail: number;
  warning: number;
  suppressed: number;
  notApplicable: number;
  blockersByStage: Record<BlockingStage, number>;
  topCritical: RuleResult[];
  readinessImpact: number;
}

export interface RuleEvaluationResult {
  results: RuleResult[];
  summary: RuleSummary;
}

function computeSeverityAndStatus(
  rule: DesignRule,
  ctx: RuleContext,
  rawStatus: "pass" | "fail" | "warning" | "not_applicable",
  outcomeSeverity: RuleSeverity | undefined,
): { severity: RuleSeverity; status: Exclude<RuleStatus, "suppressed"> } {
  const base = outcomeSeverity ?? rule.defaultSeverity;
  const currentTL = STAGE_TIMELINE[ctx.currentStage];
  const bTL = BLOCKING_TIMELINE[rule.blockingStage];
  const reached = rule.blockingStage !== "none" && currentTL >= bTL;

  if (rawStatus === "fail") {
    if (base === "critical") return { severity: "critical", status: "fail" };
    if (reached) return { severity: base === "info" || base === "warning" ? "error" : base, status: "fail" };
    // Not yet at its blocking stage — surface as a warning.
    return { severity: "warning", status: "warning" };
  }
  return { severity: base, status: rawStatus };
}

/** Evaluate the full rule set against the context. Deterministic + sorted. */
export function evaluateRules(rules: DesignRule[], ctx: RuleContext): RuleEvaluationResult {
  const results: RuleResult[] = [];
  const createdAt = nowIso();

  for (const rule of rules) {
    if (!rule.enabledByDefault) continue;
    if (!rule.appliesToStages.includes(ctx.currentStage)) continue;
    const evaluator = EVALUATORS[rule.evaluatorKey];
    if (!evaluator) continue;
    const outcome = evaluator(ctx);

    if (outcome.status === "not_applicable") {
      results.push(mkResult(rule, "not_applicable", rule.defaultSeverity, outcome.message, outcome.message, [], outcome.suggestedFixes ?? rule.suggestedFixes, null, createdAt));
      continue;
    }

    const { severity, status } = computeSeverityAndStatus(rule, ctx, outcome.status, outcome.severity);
    const affected = outcome.affectedNodeIds ?? [];
    const fixes = outcome.suggestedFixes ?? rule.suggestedFixes;

    // Suppression only applies to gaps (fail/warning).
    if (status === "fail" || status === "warning") {
      const supp = findActiveSuppression(rule, affected, ctx.suppressions, ctx.currentStage, ctx.currentRevision?.id);
      if (supp) {
        results.push(mkResult(rule, "suppressed", severity, outcome.message, outcome.explanation ?? "", affected, fixes, supp.id, createdAt));
        continue;
      }
    }

    results.push(mkResult(rule, status, severity, outcome.message, outcome.explanation ?? "", affected, fixes, null, createdAt));
  }

  results.sort((a, b) => STATUS_RANK[a.status] - STATUS_RANK[b.status] || SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity] || a.ruleCode.localeCompare(b.ruleCode));
  return { results, summary: summarize(rules, results, ctx) };
}

function mkResult(rule: DesignRule, status: RuleStatus, severity: RuleSeverity, message: string, explanation: string, affectedNodeIds: string[], suggestedFixes: string[], suppressionId: string | null, createdAt: string): RuleResult {
  return {
    id: `res_${rule.ruleCode}`,
    ruleId: rule.id,
    ruleCode: rule.ruleCode,
    title: rule.title,
    category: rule.category,
    severity,
    status,
    message,
    explanation,
    affectedNodeIds,
    affectedArtifactRefs: affectedNodeIds,
    suggestedFixes,
    blockingStage: rule.blockingStage,
    suppressionId,
    createdAt,
  };
}

function summarize(rules: DesignRule[], results: RuleResult[], ctx: RuleContext): RuleSummary {
  const blockersByStage = Object.fromEntries(BLOCKING_STAGES.map((s) => [s, 0])) as Record<BlockingStage, number>;
  for (const r of results) if (r.status === "fail" && r.blockingStage !== "none") blockersByStage[r.blockingStage] += 1;
  const currentTL = STAGE_TIMELINE[ctx.currentStage];
  const readinessImpact = results.filter((r) => r.status === "fail" && r.blockingStage !== "none" && currentTL >= BLOCKING_TIMELINE[r.blockingStage]).length;
  return {
    totalRules: rules.filter((r) => r.enabledByDefault && r.appliesToStages.includes(ctx.currentStage)).length,
    pass: results.filter((r) => r.status === "pass").length,
    fail: results.filter((r) => r.status === "fail").length,
    warning: results.filter((r) => r.status === "warning").length,
    suppressed: results.filter((r) => r.status === "suppressed").length,
    notApplicable: results.filter((r) => r.status === "not_applicable").length,
    blockersByStage,
    topCritical: results.filter((r) => r.status === "fail" && r.severity === "critical").slice(0, 8),
    readinessImpact,
  };
}

// ---------- filters used by UI + exports ----------

export function blockersForStage(results: RuleResult[], stage: BlockingStage): RuleResult[] {
  return results.filter((r) => r.status === "fail" && r.blockingStage === stage);
}

export function failingResults(results: RuleResult[]): RuleResult[] {
  return results.filter((r) => r.status === "fail");
}

export function pcbBlockers(results: RuleResult[]): RuleResult[] {
  return results.filter((r) => r.status === "fail" && (r.blockingStage === "pcb_prep" || r.blockingStage === "pcb_manufacture"));
}

export function pilotBlockers(results: RuleResult[]): RuleResult[] {
  return results.filter((r) => r.status === "fail" && (r.blockingStage === "pilot" || r.blockingStage === "greenhouse_test"));
}
