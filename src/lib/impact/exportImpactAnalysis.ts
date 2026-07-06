import { toCsv } from "@/lib/export/exportTypes";
import {
  IMPACT_DISCLAIMER,
  IMPACT_TYPE_LABEL,
  RECOMMENDATION_LABEL,
  SCENARIO_TYPE_LABEL,
  STALE_ACTION_LABEL,
  TARGET_STAGE_LABEL,
  type ImpactResult,
  type ImpactScenario,
} from "./impactTypes";

export function exportImpactAnalysisMarkdown(scenario: ImpactScenario, result: ImpactResult): string {
  const L: string[] = [];
  L.push(`# Bloomii Impact Analysis — ${scenario.title}`);
  L.push("");
  L.push(`> ${IMPACT_DISCLAIMER}`);
  L.push("");
  L.push(`**Change type:** ${SCENARIO_TYPE_LABEL[scenario.scenarioType]} · **Target stage:** ${TARGET_STAGE_LABEL[scenario.targetStage]}  `);
  L.push(`**Proposed change:** ${scenario.proposedChangeSummary || scenario.description}`);
  L.push("");
  L.push(`## Recommendation: ${RECOMMENDATION_LABEL[result.recommendation]} (severity: ${result.severity})`);
  L.push("");
  L.push(result.rationale);
  L.push("");
  L.push(`## Summary`);
  L.push(`- ${result.summary}`);
  L.push("");
  if (result.ruleViolations.length) {
    L.push("## Rule violations", "");
    for (const v of result.ruleViolations) L.push(`- [${v.severity}] ${v.ruleCode}: ${v.message}`);
    L.push("");
  }
  L.push("## Affected artifacts", "");
  if (result.affectedArtifacts.length === 0) L.push("- None found in the captured relationships.");
  for (const a of result.affectedArtifacts) L.push(`- **${a.title}** (${a.artifactType}) — ${IMPACT_TYPE_LABEL[a.impactType]} [${a.severity}]: ${a.reason}`);
  L.push("");
  L.push("## Required actions", "");
  for (const ra of result.requiredActions) L.push(`- ${ra.title} — ${ra.detail}`);
  L.push("");
  if (result.staleArtifacts.length) {
    L.push("## Stale artifacts", "");
    for (const s of result.staleArtifacts) L.push(`- ${s.title} → ${STALE_ACTION_LABEL[s.recommendedAction]} (${s.staleReason})`);
    L.push("");
  }
  L.push("_This analysis does not auto-apply changes. Confirm updates before proceeding._");
  return L.join("\n");
}

export function exportAffectedArtifactsCsv(result: ImpactResult): string {
  const rows = result.affectedArtifacts.map((a) => [a.title, a.artifactType, IMPACT_TYPE_LABEL[a.impactType], a.severity, a.reason, a.suggestedAction, a.nodeId]);
  return toCsv(["Artifact", "Type", "Impact", "Severity", "Reason", "Suggested action", "Node id"], rows);
}

export function exportStaleArtifactsMarkdown(result: ImpactResult): string {
  const L: string[] = ["# Bloomii Stale Artifacts", "", `> ${IMPACT_DISCLAIMER}`, ""];
  if (result.staleArtifacts.length === 0) { L.push("- No stale artifacts."); return L.join("\n"); }
  for (const s of result.staleArtifacts) {
    L.push(`- **${s.title}** [${s.severity}] → ${STALE_ACTION_LABEL[s.recommendedAction]}`);
    L.push(`  - ${s.staleReason} (current revision: ${s.currentRevisionId})`);
  }
  return L.join("\n");
}

export function exportRequiredActionsMarkdown(result: ImpactResult): string {
  const L: string[] = ["# Bloomii Required Update Actions", "", `> ${IMPACT_DISCLAIMER}`, ""];
  if (result.requiredActions.length === 0) { L.push("- No required actions."); return L.join("\n"); }
  for (const ra of result.requiredActions) L.push(`- [ ] **${ra.title}** (${ra.severity}) — ${ra.detail}`);
  return L.join("\n");
}

export function exportRevisionChangeRequestMarkdown(scenario: ImpactScenario, result: ImpactResult): string {
  const c = result.recommendedRevisionChange;
  const L: string[] = ["# Bloomii Revision Change Request (suggested)", "", `> ${IMPACT_DISCLAIMER}`, ""];
  L.push(`**Title:** ${c.title}  `);
  L.push(`**Type:** ${c.changeType} · **Reason:** ${c.reason}  `);
  L.push(`**Target stage:** ${TARGET_STAGE_LABEL[scenario.targetStage]}`);
  L.push("");
  L.push(`## Description`);
  L.push(c.description || "(none)");
  L.push("");
  L.push(`## Affected artifacts (${c.affectedIds.length})`);
  for (const id of c.affectedIds.slice(0, 40)) L.push(`- ${id}`);
  L.push("");
  L.push(`## Verification`);
  L.push(`- ${c.verificationMethod}`);
  L.push("");
  L.push(`_Recommendation: ${RECOMMENDATION_LABEL[result.recommendation]}. Confirm before creating the change._`);
  return L.join("\n");
}
