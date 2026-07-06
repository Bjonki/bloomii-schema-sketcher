import { toCsv } from "@/lib/export/exportTypes";
import {
  CRITICALITY_LABEL,
  FMEA_DISCLAIMER,
  FMEA_DUE_STAGE_LABEL,
  MITIGATION_STATUS_LABEL,
  SUBSYSTEM_LABEL,
  type FmeaItem,
} from "./fmeaTypes";
import {
  mitigationsNotLinkedToRevision,
  sortByRpn,
  summarizeFmea,
  unmitigatedHighCritical,
} from "./fmeaEngine";
import { coverageSummary, testCoverageGaps } from "./fmeaCoverage";

/**
 * FMEA exports (deterministic Markdown + CSV).
 *
 * 1. bloomii_hardware_fmea.md
 * 2. bloomii_hardware_fmea.csv
 * 3. top_hardware_risks.md
 * 4. fmea_mitigation_plan.md
 * 5. fmea_test_coverage_gaps.md
 */

// ---------- 1. bloomii_hardware_fmea.md ----------

export function exportFmeaMarkdown(items: FmeaItem[]): string {
  const s = summarizeFmea(items);
  const cov = coverageSummary(items);
  const L: string[] = [];
  L.push("# Bloomii Hardware FMEA");
  L.push("");
  L.push(`> ${FMEA_DISCLAIMER}`);
  L.push("");
  L.push("## Summary");
  L.push(`- Items: **${s.total}** — critical ${s.critical}, high ${s.high}, medium ${s.medium}, low ${s.low}`);
  L.push(`- Unmitigated high/critical: ${s.unmitigated} · No test coverage: ${s.noTestCoverage}`);
  L.push(`- Test coverage: ${cov.testCoveragePct}% · Requirement coverage: ${cov.requirementCoveragePct}% · Mitigated: ${cov.mitigatedPct}%`);
  L.push(`- Max RPN: ${s.maxRpn} · Mean RPN: ${s.meanRpn}`);
  L.push("");
  L.push("## FMEA table (sorted by RPN)");
  L.push("");
  L.push("| Code | Subsystem | Failure mode | Effect | S | O | D | RPN | Criticality | Mitigation | Due |");
  L.push("| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |");
  for (const i of sortByRpn(items)) {
    L.push(`| ${i.fmeaCode} | ${SUBSYSTEM_LABEL[i.subsystem]} | ${i.failureMode} | ${i.effect} | ${i.severity} | ${i.occurrence} | ${i.detection} | ${i.rpn} | ${CRITICALITY_LABEL[i.criticality]} | ${MITIGATION_STATUS_LABEL[i.mitigationStatus]} | ${FMEA_DUE_STAGE_LABEL[i.dueStage]} |`);
  }
  L.push("");
  L.push("## Detail");
  L.push("");
  for (const i of sortByRpn(items)) {
    L.push(`### ${i.fmeaCode} — ${i.failureMode} (RPN ${i.rpn}, ${CRITICALITY_LABEL[i.criticality]})`);
    L.push(`- **Subsystem:** ${SUBSYSTEM_LABEL[i.subsystem]} · **Function:** ${i.function}`);
    L.push(`- **Effect:** ${i.effect}`);
    L.push(`- **S/O/D:** ${i.severity}/${i.occurrence}/${i.detection}`);
    if (i.potentialCauses.length) L.push(`- **Causes:** ${i.potentialCauses.join("; ")}`);
    if (i.currentControls) L.push(`- **Current controls:** ${i.currentControls}`);
    if (i.recommendedMitigations.length) L.push(`- **Recommended mitigations:** ${i.recommendedMitigations.join("; ")}`);
    L.push(`- **Mitigation status:** ${MITIGATION_STATUS_LABEL[i.mitigationStatus]} · **Due:** ${FMEA_DUE_STAGE_LABEL[i.dueStage]}`);
    const links = [
      i.linkedRequirementIds.length ? `requirements: ${i.linkedRequirementIds.join(", ")}` : "",
      i.linkedTestCaseIds.length ? `tests: ${i.linkedTestCaseIds.join(", ")}` : "",
      i.linkedPcbConstraintIds.length ? `PCB: ${i.linkedPcbConstraintIds.join(", ")}` : "",
      i.linkedBlockIds.length ? `blocks: ${i.linkedBlockIds.join(", ")}` : "",
    ].filter(Boolean);
    if (links.length) L.push(`- **Links:** ${links.join(" · ")}`);
    if (i.verificationEvidence) L.push(`- **Verification:** ${i.verificationEvidence}`);
    L.push("");
  }
  return L.join("\n");
}

// ---------- 2. bloomii_hardware_fmea.csv ----------

export function exportFmeaCsv(items: FmeaItem[]): string {
  const headers = ["Code", "Subsystem", "Function", "Failure mode", "Effect", "Severity", "Occurrence", "Detection", "RPN", "Criticality", "Mitigation status", "Recommended mitigations", "Linked tests", "Linked PCB", "Linked requirements", "Due stage", "Owner"];
  const rows = sortByRpn(items).map((i) => [
    i.fmeaCode,
    SUBSYSTEM_LABEL[i.subsystem],
    i.function,
    i.failureMode,
    i.effect,
    i.severity,
    i.occurrence,
    i.detection,
    i.rpn,
    CRITICALITY_LABEL[i.criticality],
    MITIGATION_STATUS_LABEL[i.mitigationStatus],
    i.recommendedMitigations.join("; "),
    i.linkedTestCaseIds.join("; ") || "—",
    i.linkedPcbConstraintIds.join("; ") || "—",
    i.linkedRequirementIds.join("; ") || "—",
    FMEA_DUE_STAGE_LABEL[i.dueStage],
    i.owner || "—",
  ]);
  return toCsv(headers, rows);
}

// ---------- 3. top_hardware_risks.md ----------

export function exportTopHardwareRisks(items: FmeaItem[], topN = 10): string {
  const L: string[] = [];
  L.push("# Top Hardware Risks (by RPN)");
  L.push("");
  L.push(`> ${FMEA_DISCLAIMER}`);
  L.push("");
  for (const i of sortByRpn(items).slice(0, topN)) {
    L.push(`## ${i.fmeaCode} — ${i.failureMode}`);
    L.push(`- **RPN ${i.rpn}** (${CRITICALITY_LABEL[i.criticality]}) · S/O/D ${i.severity}/${i.occurrence}/${i.detection}`);
    L.push(`- **Effect:** ${i.effect}`);
    L.push(`- **Mitigations:** ${i.recommendedMitigations.join("; ") || "—"} (${MITIGATION_STATUS_LABEL[i.mitigationStatus]})`);
    L.push("");
  }
  return L.join("\n");
}

// ---------- 4. fmea_mitigation_plan.md ----------

export function exportMitigationPlan(items: FmeaItem[]): string {
  const L: string[] = [];
  L.push("# FMEA Mitigation Plan");
  L.push("");
  L.push(`> ${FMEA_DISCLAIMER}`);
  L.push("");
  const open = unmitigatedHighCritical(items);
  L.push(`## Priority mitigations (${open.length} unmitigated high/critical)`);
  if (open.length === 0) L.push("_No unmitigated high/critical items._");
  else for (const i of sortByRpn(open)) {
    L.push(`### ${i.fmeaCode} — ${i.failureMode} (RPN ${i.rpn})`);
    L.push(`- **Due:** ${FMEA_DUE_STAGE_LABEL[i.dueStage]} · **Status:** ${MITIGATION_STATUS_LABEL[i.mitigationStatus]}`);
    for (const m of i.recommendedMitigations) L.push(`- [ ] ${m}`);
    L.push("");
  }
  const unlinked = mitigationsNotLinkedToRevision(items);
  L.push("## Implemented mitigations not linked to a revision");
  if (unlinked.length === 0) L.push("_All implemented/verified mitigations are linked to a revision._");
  else for (const i of unlinked) L.push(`- ${i.fmeaCode} — ${i.failureMode} (${MITIGATION_STATUS_LABEL[i.mitigationStatus]})`);
  L.push("");
  return L.join("\n");
}

// ---------- 5. fmea_test_coverage_gaps.md ----------

export function exportTestCoverageGaps(items: FmeaItem[]): string {
  const L: string[] = [];
  L.push("# FMEA Test Coverage Gaps");
  L.push("");
  L.push(`> ${FMEA_DISCLAIMER}`);
  L.push("");
  const gaps = testCoverageGaps(items);
  if (gaps.length === 0) {
    L.push("_Every high/critical failure mode has at least one linked test._");
    return L.join("\n");
  }
  L.push(`**${gaps.length} high/critical failure mode(s) with no linked test — add risk-based tests.**`);
  L.push("");
  for (const i of sortByRpn(gaps)) {
    L.push(`- **${i.fmeaCode}** [${CRITICALITY_LABEL[i.criticality]}, RPN ${i.rpn}] ${i.failureMode} — recommend: ${i.recommendedMitigations.find((m) => /test/i.test(m)) ?? "add a verification test"}`);
  }
  L.push("");
  return L.join("\n");
}
