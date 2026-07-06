import { toCsv } from "@/lib/export/exportTypes";
import {
  computeAllGaps,
  summarizeGaps,
} from "./traceabilityValidation";
import {
  computeCoverageSummary,
  computeRequirementCoverage,
  describeTarget,
  resolveTargets,
  type TraceabilityContext,
} from "./traceabilityEngine";
import {
  CATEGORY_LABEL,
  COVERAGE_LABEL,
  PRIORITY_LABEL,
  STATUS_LABEL,
  TRACEABILITY_DISCLAIMER,
  type HardwareRequirement,
  type TraceabilityLink,
} from "./traceabilityTypes";

/**
 * Traceability exports — deterministic Markdown + CSV artifacts.
 *
 * 1. traceability_matrix.md
 * 2. traceability_matrix.csv
 * 3. traceability_gaps.md
 * 4. requirements_list.md
 * 5. requirement_coverage_report.md
 */

function names(type: Parameters<typeof describeTarget>[0], ids: string[], ctx: TraceabilityContext): string {
  if (ids.length === 0) return "—";
  return ids.map((id) => describeTarget(type, id, ctx)).join("; ");
}

// ---------- 1. traceability_matrix.md ----------

export function exportTraceabilityMatrixMarkdown(
  ctx: TraceabilityContext,
  requirements: HardwareRequirement[],
  links: TraceabilityLink[],
): string {
  const summary = computeCoverageSummary(requirements, ctx, links);
  const gaps = computeAllGaps(requirements, ctx, links);
  const gapSummary = summarizeGaps(gaps);
  const covById = new Map(requirements.map((r) => [r.id, computeRequirementCoverage(r, ctx, links)]));

  const lines: string[] = [];
  lines.push("# Bloomii Hardware Requirements Traceability Matrix");
  lines.push("");
  lines.push(`> ${TRACEABILITY_DISCLAIMER}`);
  lines.push("");
  lines.push(`**Project:** ${ctx.project.projectName}  `);
  lines.push(`**Revision:** ${ctx.project.revision}  `);
  lines.push(`**Generated:** ${new Date().toISOString()}`);
  lines.push("");

  // Coverage summary.
  lines.push("## Coverage summary");
  lines.push("");
  lines.push(`- Requirements: **${summary.totalRequirements}** (average coverage ${summary.averageScore}/100)`);
  lines.push(`- Fully covered (≥85): ${summary.fullyCovered} · Partial: ${summary.partiallyCovered} · Uncovered (<40): ${summary.uncovered}`);
  lines.push(`- Must requirements: ${summary.mustCovered}/${summary.mustTotal} covered (${summary.mustUncovered} not yet covered)`);
  lines.push(`- Without tests: ${summary.withoutTests} · Without implementation: ${summary.withoutImplementation}`);
  lines.push(`- Scope exclusions verified: ${summary.exclusionsVerified}/${summary.exclusionsTotal}`);
  lines.push(`- Gaps: ${gapSummary.total} (critical ${gapSummary.critical}, error ${gapSummary.error}, warning ${gapSummary.warning}, info ${gapSummary.info})`);
  lines.push("");

  // Requirement table.
  lines.push("## Requirement traceability table");
  lines.push("");
  lines.push("| Code | Title | Pri | Status | Blocks | Firmware | Telemetry | PCB | Tests | Risks | Coverage |");
  lines.push("| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |");
  for (const req of requirements) {
    const t = resolveTargets(req, links);
    const cov = covById.get(req.id)!;
    lines.push(
      `| ${req.requirementCode} | ${req.title} | ${PRIORITY_LABEL[req.priority]} | ${STATUS_LABEL[req.status]} | ${t.block.length} | ${t.firmware_module.length} | ${t.telemetry_field.length} | ${t.pcb_constraint.length} | ${t.test_case.length} | ${t.risk.length} | ${cov.overallCoverageScore} |`,
    );
  }
  lines.push("");

  // Gap analysis.
  lines.push("## Gap analysis");
  lines.push("");
  if (gaps.length === 0) {
    lines.push("_No traceability gaps detected._");
  } else {
    lines.push("| Severity | Requirement | Gap | Recommendation |");
    lines.push("| --- | --- | --- | --- |");
    for (const g of gaps) {
      const code = requirements.find((r) => r.id === g.requirementId)?.requirementCode ?? "—";
      lines.push(`| ${g.severity} | ${code} | ${g.title} | ${g.recommendation} |`);
    }
  }
  lines.push("");

  // Uncovered must requirements.
  lines.push("## Uncovered must requirements");
  lines.push("");
  const uncoveredMust = requirements.filter((r) => r.priority === "must" && (covById.get(r.id)?.overallCoverageScore ?? 0) < 70);
  if (uncoveredMust.length === 0) lines.push("_All must requirements meet the coverage threshold._");
  else for (const r of uncoveredMust) lines.push(`- **${r.requirementCode}** — ${r.title} (${covById.get(r.id)?.overallCoverageScore ?? 0}/100)`);
  lines.push("");

  // Requirements without tests.
  lines.push("## Requirements without tests");
  lines.push("");
  const noTests = requirements.filter((r) => r.category !== "scope_exclusion" && covById.get(r.id)?.testCoverage === "none");
  if (noTests.length === 0) lines.push("_Every verifiable requirement has at least one test._");
  else for (const r of noTests) lines.push(`- **${r.requirementCode}** — ${r.title}`);
  lines.push("");

  // Tests without requirements.
  lines.push("## Tests without requirements");
  lines.push("");
  const orphanTests = gaps.filter((g) => g.gapType === "orphan_test");
  if (orphanTests.length === 0) lines.push("_Every test case verifies at least one requirement._");
  else for (const g of orphanTests) lines.push(`- ${g.title.replace("Orphan test: ", "")}`);
  lines.push("");

  // Scope exclusion verification.
  lines.push("## Scope exclusion verification");
  lines.push("");
  const exclusions = requirements.filter((r) => r.category === "scope_exclusion");
  lines.push("| Code | Exclusion | Verified |");
  lines.push("| --- | --- | --- |");
  for (const r of exclusions) {
    const cov = covById.get(r.id)!;
    lines.push(`| ${r.requirementCode} | ${r.title} | ${cov.exclusionVerified ? "✅ verified" : "⚠️ not verified"} |`);
  }
  lines.push("");

  // Recommended next actions.
  lines.push("## Recommended next actions");
  lines.push("");
  const actions = recommendedActions(requirements, ctx, links);
  if (actions.length === 0) lines.push("_No outstanding traceability actions._");
  else for (const a of actions) lines.push(`- ${a}`);
  lines.push("");

  return lines.join("\n");
}

function recommendedActions(requirements: HardwareRequirement[], ctx: TraceabilityContext, links: TraceabilityLink[]): string[] {
  const gaps = computeAllGaps(requirements, ctx, links);
  const out: string[] = [];
  const codeOf = (id: string) => requirements.find((r) => r.id === id)?.requirementCode ?? "";
  const criticalMust = gaps.filter((g) => g.severity === "critical");
  for (const g of criticalMust.slice(0, 5)) out.push(`Resolve critical gap on ${codeOf(g.requirementId) || "design"}: ${g.title}.`);
  const noImpl = gaps.filter((g) => g.gapType === "no_implementation");
  if (noImpl.length) out.push(`Add implementation links for ${noImpl.length} requirement(s) with no implementation.`);
  const noTest = gaps.filter((g) => g.gapType === "no_test");
  if (noTest.length) out.push(`Add or link test cases for ${noTest.length} untested requirement(s).`);
  const orphanBlocks = gaps.filter((g) => g.gapType === "orphan_block");
  if (orphanBlocks.length) out.push(`Trace ${orphanBlocks.length} orphan block(s) to a requirement.`);
  return out;
}

// ---------- 2. traceability_matrix.csv ----------

export function exportTraceabilityMatrixCsv(
  ctx: TraceabilityContext,
  requirements: HardwareRequirement[],
  links: TraceabilityLink[],
): string {
  const headers = [
    "Requirement code",
    "Title",
    "Priority",
    "Status",
    "Category",
    "Blocks",
    "Components",
    "Nets",
    "Firmware",
    "Telemetry",
    "PCB constraints",
    "Tests",
    "QA",
    "Risks/FMEA",
    "Coverage score",
    "Gaps",
  ];
  const allGaps = computeAllGaps(requirements, ctx, links);
  const rows = requirements.map((req) => {
    const t = resolveTargets(req, links);
    const cov = computeRequirementCoverage(req, ctx, links);
    const gapCount = allGaps.filter((g) => g.requirementId === req.id).length;
    return [
      req.requirementCode,
      req.title,
      PRIORITY_LABEL[req.priority],
      STATUS_LABEL[req.status],
      CATEGORY_LABEL[req.category],
      names("block", t.block, ctx),
      names("component", t.component, ctx),
      names("net", t.net, ctx),
      names("firmware_module", t.firmware_module, ctx),
      t.telemetry_field.join("; ") || "—",
      names("pcb_constraint", t.pcb_constraint, ctx),
      names("test_case", t.test_case, ctx),
      t.qa_check.join("; ") || "—",
      [...t.risk, ...t.fmea_item].join("; ") || "—",
      cov.overallCoverageScore,
      gapCount,
    ];
  });
  return toCsv(headers, rows);
}

// ---------- 3. traceability_gaps.md ----------

export function exportTraceabilityGapsMarkdown(
  ctx: TraceabilityContext,
  requirements: HardwareRequirement[],
  links: TraceabilityLink[],
): string {
  const gaps = computeAllGaps(requirements, ctx, links);
  const s = summarizeGaps(gaps);
  const lines: string[] = [];
  lines.push("# Bloomii Traceability Gaps");
  lines.push("");
  lines.push(`> ${TRACEABILITY_DISCLAIMER}`);
  lines.push("");
  lines.push(`**Revision:** ${ctx.project.revision}  `);
  lines.push(`**Total gaps:** ${s.total} (critical ${s.critical}, error ${s.error}, warning ${s.warning}, info ${s.info})`);
  lines.push("");
  for (const sev of ["critical", "error", "warning", "info"] as const) {
    const group = gaps.filter((g) => g.severity === sev);
    if (group.length === 0) continue;
    lines.push(`## ${sev[0].toUpperCase()}${sev.slice(1)} (${group.length})`);
    lines.push("");
    for (const g of group) {
      const code = requirements.find((r) => r.id === g.requirementId)?.requirementCode;
      lines.push(`- **${code ? `${code} — ` : ""}${g.title}**`);
      lines.push(`  - ${g.description}`);
      lines.push(`  - _Recommendation:_ ${g.recommendation}`);
    }
    lines.push("");
  }
  return lines.join("\n");
}

// ---------- 4. requirements_list.md ----------

export function exportRequirementsListMarkdown(ctx: TraceabilityContext, requirements: HardwareRequirement[]): string {
  const lines: string[] = [];
  lines.push("# Bloomii Hardware Requirements");
  lines.push("");
  lines.push(`> ${TRACEABILITY_DISCLAIMER}`);
  lines.push("");
  lines.push(`**Revision:** ${ctx.project.revision}`);
  lines.push("");
  for (const req of requirements) {
    lines.push(`## ${req.requirementCode} — ${req.title}`);
    lines.push("");
    lines.push(`- **Category:** ${CATEGORY_LABEL[req.category]} · **Priority:** ${PRIORITY_LABEL[req.priority]} · **Status:** ${STATUS_LABEL[req.status]}`);
    lines.push(`- **Source:** ${req.source}`);
    lines.push(`- **Description:** ${req.description}`);
    lines.push(`- **Rationale:** ${req.rationale}`);
    if (req.acceptanceCriteria.length) {
      lines.push("- **Acceptance criteria:**");
      for (const a of req.acceptanceCriteria) lines.push(`  - ${a}`);
    }
    if (req.notes) lines.push(`- **Notes:** ${req.notes}`);
    lines.push("");
  }
  return lines.join("\n");
}

// ---------- 5. requirement_coverage_report.md ----------

export function exportRequirementCoverageReportMarkdown(
  ctx: TraceabilityContext,
  requirements: HardwareRequirement[],
  links: TraceabilityLink[],
): string {
  const summary = computeCoverageSummary(requirements, ctx, links);
  const lines: string[] = [];
  lines.push("# Bloomii Requirement Coverage Report");
  lines.push("");
  lines.push(`> ${TRACEABILITY_DISCLAIMER}`);
  lines.push("");
  lines.push(`**Revision:** ${ctx.project.revision}  `);
  lines.push(`**Average coverage:** ${summary.averageScore}/100 · **Must covered:** ${summary.mustCovered}/${summary.mustTotal}`);
  lines.push("");
  for (const req of requirements) {
    const cov = computeRequirementCoverage(req, ctx, links);
    lines.push(`## ${req.requirementCode} — ${req.title} (${cov.overallCoverageScore}/100)`);
    lines.push("");
    lines.push(
      `- Implementation: **${COVERAGE_LABEL[cov.implementationCoverage]}** · Tests: **${COVERAGE_LABEL[cov.testCoverage]}** · Risk: **${COVERAGE_LABEL[cov.riskCoverage]}** · Artifacts: **${COVERAGE_LABEL[cov.artifactCoverage]}**`,
    );
    for (const e of cov.explanation) lines.push(`- ${e}`);
    lines.push("");
  }
  return lines.join("\n");
}

// ---------- bundle ----------

export function exportTraceabilityBundle(
  ctx: TraceabilityContext,
  requirements: HardwareRequirement[],
  links: TraceabilityLink[],
): string {
  return [
    exportTraceabilityMatrixMarkdown(ctx, requirements, links),
    "\n\n---\n\n",
    exportTraceabilityGapsMarkdown(ctx, requirements, links),
    "\n\n---\n\n",
    exportRequirementCoverageReportMarkdown(ctx, requirements, links),
  ].join("\n");
}
