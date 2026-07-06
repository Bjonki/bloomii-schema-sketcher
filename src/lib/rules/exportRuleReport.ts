import { toCsv } from "@/lib/export/exportTypes";
import {
  BLOCKING_STAGES,
  BLOCKING_STAGE_LABEL,
  CATEGORY_LABEL,
  RULES_DISCLAIMER,
  STAGE_LABEL,
  STATUS_LABEL,
  type DesignRule,
  type RuleContext,
  type RuleResult,
  type RuleSuppression,
} from "./ruleTypes";
import { blockersForStage, pcbBlockers, pilotBlockers, type RuleSummary } from "./ruleEngine";

export function exportDesignRuleReport(rules: DesignRule[], results: RuleResult[], summary: RuleSummary, ctx: RuleContext): string {
  const L: string[] = [];
  L.push(`# Bloomii Design Rule Report (rev ${ctx.project.revision})`);
  L.push("");
  L.push(`> ${RULES_DISCLAIMER}`);
  L.push("");
  L.push(`**Stage:** ${STAGE_LABEL[ctx.currentStage]}  `);
  L.push(`**Rules evaluated:** ${summary.totalRules} — pass ${summary.pass}, fail ${summary.fail}, warning ${summary.warning}, suppressed ${summary.suppressed}, n/a ${summary.notApplicable}`);
  L.push("");
  L.push("## Blockers by stage", "");
  for (const s of BLOCKING_STAGES) if (s !== "none" && summary.blockersByStage[s] > 0) L.push(`- ${BLOCKING_STAGE_LABEL[s]}: ${summary.blockersByStage[s]}`);
  if (BLOCKING_STAGES.every((s) => s === "none" || summary.blockersByStage[s] === 0)) L.push("- No blocking failures.");
  L.push("");
  L.push("## Failures", "");
  const fails = results.filter((r) => r.status === "fail");
  if (fails.length === 0) L.push("- None.");
  for (const r of fails) {
    L.push(`- **${r.ruleCode} — ${r.title}** [${r.severity}, ${BLOCKING_STAGE_LABEL[r.blockingStage]}]`);
    L.push(`  - ${r.message} ${r.explanation}`);
    if (r.suggestedFixes.length) L.push(`  - Fix: ${r.suggestedFixes.join("; ")}`);
  }
  L.push("");
  L.push("## Warnings", "");
  const warns = results.filter((r) => r.status === "warning");
  if (warns.length === 0) L.push("- None.");
  for (const r of warns) L.push(`- ${r.ruleCode}: ${r.message}`);
  L.push("");
  void rules;
  L.push("_Passing rules means no flagged gaps for this stage — not compliance, certification or manufacturing readiness._");
  return L.join("\n");
}

export function exportDesignRuleResultsCsv(results: RuleResult[]): string {
  const rows = results.map((r) => [
    r.ruleCode,
    r.title,
    CATEGORY_LABEL[r.category],
    r.severity,
    STATUS_LABEL[r.status],
    BLOCKING_STAGE_LABEL[r.blockingStage],
    r.affectedNodeIds.join("; "),
    r.suggestedFixes.join("; "),
    r.suppressionId ?? "",
  ]);
  return toCsv(["Rule", "Title", "Category", "Severity", "Status", "Blocking stage", "Affected nodes", "Suggested fix", "Suppression"], rows);
}

export function exportStageReadinessBlockers(results: RuleResult[]): string {
  const L: string[] = ["# Bloomii Stage Readiness Blockers", "", `> ${RULES_DISCLAIMER}`, ""];
  for (const s of BLOCKING_STAGES) {
    if (s === "none") continue;
    const items = blockersForStage(results, s);
    L.push(`## ${BLOCKING_STAGE_LABEL[s]} (${items.length})`, "");
    if (items.length === 0) L.push("- None.");
    for (const r of items) L.push(`- ${r.ruleCode} [${r.severity}]: ${r.message}`);
    L.push("");
  }
  return L.join("\n");
}

export function exportSuppressedRules(results: RuleResult[], suppressions: RuleSuppression[], rules: DesignRule[]): string {
  const byId = new Map(rules.map((r) => [r.id, r]));
  const suppById = new Map(suppressions.map((s) => [s.id, s]));
  const L: string[] = ["# Bloomii Suppressed Design Rules", "", `> ${RULES_DISCLAIMER}`, "", "Suppressions do not delete issues — they record an accepted, time-boxed decision.", ""];
  const suppressed = results.filter((r) => r.status === "suppressed");
  if (suppressed.length === 0) L.push("- No suppressed rules.");
  for (const r of suppressed) {
    const s = r.suppressionId ? suppById.get(r.suppressionId) : undefined;
    const rule = byId.get(r.ruleId);
    L.push(`## ${r.ruleCode} — ${rule?.title ?? r.title}`);
    L.push(`- Original issue: ${r.message}`);
    if (s) {
      L.push(`- Reason: ${s.reason || "(none)"}`);
      L.push(`- Accepted by: ${s.acceptedBy || "(unspecified)"} · Expires at: ${s.expiresAtStage} · Revision: ${s.appliesToRevisionId || "any"}`);
      if (s.notes) L.push(`- Notes: ${s.notes}`);
    }
    L.push("");
  }
  return L.join("\n");
}

export function exportPcbBlockers(results: RuleResult[]): string {
  const items = pcbBlockers(results);
  const L: string[] = ["# Bloomii PCB Blockers", "", `> ${RULES_DISCLAIMER}`, "", `${items.length} PCB-stage blocker(s).`, ""];
  if (items.length === 0) L.push("- None.");
  for (const r of items) { L.push(`- **${r.ruleCode} — ${r.title}** [${r.severity}]`); L.push(`  - ${r.message} ${r.explanation}`); if (r.suggestedFixes.length) L.push(`  - Fix: ${r.suggestedFixes[0]}`); }
  return L.join("\n");
}

export function exportPilotBlockers(results: RuleResult[]): string {
  const items = pilotBlockers(results);
  const L: string[] = ["# Bloomii Pilot Blockers", "", `> ${RULES_DISCLAIMER}`, "", `${items.length} greenhouse/pilot-stage blocker(s).`, ""];
  if (items.length === 0) L.push("- None.");
  for (const r of items) { L.push(`- **${r.ruleCode} — ${r.title}** [${r.severity}]`); L.push(`  - ${r.message} ${r.explanation}`); if (r.suggestedFixes.length) L.push(`  - Fix: ${r.suggestedFixes[0]}`); }
  return L.join("\n");
}
