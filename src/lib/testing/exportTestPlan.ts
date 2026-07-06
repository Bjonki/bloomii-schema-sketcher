import { toCsv } from "@/lib/export/exportTypes";
import type { TestCase, TestPlan } from "./testTypes";
import {
  CATEGORY_LABEL,
  PRIORITY_LABEL,
  STAGE_LABEL,
  STAGE_SHORT,
  STATUS_LABEL,
  TEST_PLAN_DISCLAIMER,
} from "./testTypes";

function phaseName(plan: TestPlan, phaseId: string): string {
  return plan.testPhases.find((p) => p.id === phaseId)?.name ?? phaseId;
}

/** Full prototype test plan Markdown document. */
export function exportTestPlanMarkdown(plan: TestPlan): string {
  const L: string[] = [];
  L.push(`# Bloomii Prototype Test Plan (rev ${plan.revision})`, "");
  L.push(`> ${TEST_PLAN_DISCLAIMER}`, "");

  L.push("## Objectives", "");
  plan.testObjectives.forEach((o) => L.push(`- ${o}`));
  L.push("");

  L.push("## Safety", "");
  L.push("- No mains-voltage testing.");
  L.push("- No unsafe water exposure to powered electronics; USB low-voltage only.");
  L.push("- Do not submerge the device.");
  L.push("- Use a qualified electrician for any greenhouse mains/power setup.");
  L.push("");

  L.push("## Required equipment", "");
  plan.requiredEquipment.forEach((e) => L.push(`- ${e}`));
  L.push("");

  for (const phase of [...plan.testPhases].sort((a, b) => a.order - b.order)) {
    L.push(`## Phase ${phase.order}: ${phase.name} — _${STAGE_LABEL[phase.stage]}_`, "");
    L.push(`${phase.purpose}`, "");
    L.push(`**Entry:** ${phase.entryCriteria.join("; ")}`);
    L.push(`**Exit:** ${phase.exitCriteria.join("; ")}`, "");
    for (const c of plan.testCases.filter((t) => t.phase === phase.id)) {
      L.push(`### ${c.id} — ${c.title} \`${c.priority}\``);
      L.push(`- **Category:** ${CATEGORY_LABEL[c.category]}`);
      L.push(`- **Purpose:** ${c.purpose}`);
      if (c.setup) L.push(`- **Setup:** ${c.setup}`);
      if (c.equipment.length) L.push(`- **Equipment:** ${c.equipment.join(", ")}`);
      if (c.steps.length) L.push(`- **Steps:** ${c.steps.map((s, i) => `(${i + 1}) ${s}`).join(" ")}`);
      if (c.dataToRecord.length) L.push(`- **Record:** ${c.dataToRecord.join(", ")}`);
      L.push(`- **Pass:** ${c.passCriteria}`);
      L.push(`- **Fail:** ${c.failCriteria}`);
      L.push(`- **Duration:** ${c.expectedDuration}`);
      L.push("");
    }
  }

  L.push("## Pass/fail — pilot may proceed only if", "");
  plan.passFailCriteria.forEach((c) => L.push(`- [ ] ${c}`));
  L.push("");

  L.push("## Coverage matrix", "");
  const cols = plan.coverageMatrix.columns;
  L.push(`| Capability | ${cols.map((c) => STAGE_SHORT[c]).join(" | ")} | Total |`);
  L.push(`| --- | ${cols.map(() => "---").join(" | ")} | --- |`);
  plan.coverageMatrix.rows.forEach((r) => L.push(`| ${r.label} | ${r.cells.map((c) => c.count || "").join(" | ")} | ${r.total} |`));
  L.push("");
  return L.join("\n");
}

/** CSV of all test cases. */
export function exportTestCasesCsv(plan: TestPlan): string {
  const header = `# ${TEST_PLAN_DISCLAIMER}`;
  const csv = toCsv(
    ["ID", "Phase", "Title", "Category", "Priority", "Purpose", "Pass Criteria", "Fail Criteria", "Duration", "Status", "Owner", "Related Blocks", "Related Risks"],
    plan.testCases.map((c) => [
      c.id,
      phaseName(plan, c.phase),
      c.title,
      CATEGORY_LABEL[c.category],
      PRIORITY_LABEL[c.priority],
      c.purpose,
      c.passCriteria,
      c.failCriteria,
      c.expectedDuration,
      STATUS_LABEL[c.status],
      c.owner,
      c.relatedBlocks.join("; "),
      c.relatedRisks.join("; "),
    ]),
  );
  return `${header}\r\n${csv}`;
}

/** A fill-in run sheet for every test case. */
export function exportTestRunSheet(plan: TestPlan): string {
  const L: string[] = [];
  L.push(`# Bloomii Test Run Sheet (rev ${plan.revision})`, "");
  L.push(`> ${TEST_PLAN_DISCLAIMER}`, "");
  L.push("Fill one block per test run. Attach photos/log references.", "");
  for (const c of plan.testCases) {
    L.push(`## ${c.id} — ${c.title}`);
    L.push("| Field | Value |");
    L.push("| --- | --- |");
    L.push("| Date | ______________ |");
    L.push("| Device ID | ______________ |");
    L.push("| Firmware version | ______________ |");
    L.push("| Tester | ______________ |");
    L.push(`| Setup | ${c.setup || "______________"} |`);
    L.push(`| Steps | ${c.steps.length ? c.steps.join("; ") : "______________"} |`);
    L.push(`| Measurements | ${c.dataToRecord.length ? c.dataToRecord.join("; ") : "______________"} |`);
    L.push("| Pass / Fail | ☐ Pass  ☐ Fail  ☐ Blocked |");
    L.push("| Notes | ______________ |");
    L.push("| Photos / log refs | ______________ |");
    L.push("");
  }
  return L.join("\n");
}

/** Pilot readiness checklist. */
export function exportPilotReadinessChecklist(plan: TestPlan): string {
  const L: string[] = [];
  L.push(`# Bloomii Pilot Readiness Checklist (rev ${plan.revision})`, "");
  L.push(`> ${TEST_PLAN_DISCLAIMER}`, "");
  L.push("Pilot hardware can proceed only if every item is checked:", "");
  plan.pilotReadinessCriteria.forEach((c) => L.push(`- [ ] ${c}`));
  L.push("");
  L.push("## Must-priority test cases", "");
  plan.testCases.filter((c) => c.priority === "must").forEach((c) => L.push(`- [ ] ${c.id} — ${c.title} (${STATUS_LABEL[c.status]})`));
  L.push("");
  return L.join("\n");
}

/** Greenhouse field-test log CSV (row per observation slot). */
export function exportGreenhouseFieldTestLogCsv(plan: TestPlan): string {
  const header = `# ${TEST_PLAN_DISCLAIMER}`;
  const greenhouse = plan.testCases.filter((c) => plan.testPhases.find((p) => p.id === c.phase)?.stage === "greenhouse_test");
  const rows = greenhouse.map((c) => [c.id, c.title, "", "", "", "", "", ""]);
  const csv = toCsv(
    ["Test ID", "Title", "Date", "Time", "Temp °C", "RH %", "Soil status", "Observation"],
    rows.length ? rows : [["", "", "", "", "", "", "", ""]],
  );
  return `${header}\r\n${csv}`;
}

/** Bench bring-up checklist (Phase 2 must-tests). */
export function exportBenchBringupChecklist(plan: TestPlan): string {
  const L: string[] = [];
  L.push(`# Bloomii Bench Bring-up Checklist (rev ${plan.revision})`, "");
  L.push(`> ${TEST_PLAN_DISCLAIMER}`, "");
  const pcb = plan.testPhases.find((p) => p.stage === "pcb_bringup");
  const cases = plan.testCases.filter((c) => c.phase === pcb?.id);
  cases.forEach((c) => L.push(`- [ ] ${c.id} — ${c.title}: ${c.passCriteria}`));
  L.push("");
  return L.join("\n");
}

/** Compact summary for embedding in the review pack / READMEs. */
export function exportTestPlanBrief(plan: TestPlan, cases: TestCase[] = plan.testCases): string {
  const musts = cases.filter((c) => c.priority === "must").length;
  const L: string[] = [];
  L.push(`**Prototype test plan (rev ${plan.revision})** — ${plan.testPhases.length} phases, ${cases.length} cases (${musts} must).`);
  L.push(`- Phases: ${[...plan.testPhases].sort((a, b) => a.order - b.order).map((p) => p.name).join(" → ")}.`);
  L.push(`- Pilot may proceed only if: ${plan.passFailCriteria.slice(0, 4).join("; ")}…`);
  return L.join("\n");
}
