import type { Project } from "@/types/schema";
import type { CopilotResponse } from "./copilotTypes";
import { bullets, numbered } from "./templates";
import type { TestPlan } from "@/lib/testing";
import { buildDefaultTestPlan, coverageGaps, risksWithoutCoverage } from "@/lib/testing";

const LINE = "---\n_Copilot is a deterministic reviewer. The test plan is a planning aid, not a safety certification._";

function resolve(project: Project, plan?: TestPlan): TestPlan {
  return plan ?? buildDefaultTestPlan(project);
}

function stageOf(plan: TestPlan, phaseId: string) {
  return plan.testPhases.find((p) => p.id === phaseId)?.stage;
}

/** "What tests should we run before PCB?" */
export function generateTpBeforePcb(project: Project, plan?: TestPlan): CopilotResponse {
  const p = resolve(project, plan);
  const cases = p.testCases.filter((c) => stageOf(p, c.phase) === "module_prototype");
  const content = [
    "## Tests to run before committing to a PCB",
    "",
    "Prove the modules first (Phase 1) so you don't bake bad assumptions into a custom board:",
    bullets(cases.map((c) => `**${c.title}** — ${c.passCriteria}`)),
    "",
    LINE,
  ].join("\n");
  return { intent: "tp_before_pcb", content, relatedBlockIds: [], relatedNetIds: [], actions: [] };
}

/** "What tests block pilot readiness?" */
export function generateTpBlockPilot(project: Project, plan?: TestPlan): CopilotResponse {
  const p = resolve(project, plan);
  const openMusts = p.testCases.filter((c) => c.priority === "must" && c.status !== "passed" && c.status !== "deferred");
  const content = [
    "## What blocks pilot readiness",
    "",
    openMusts.length === 0 ? "All must-tests are passed — check the readiness criteria too." : bullets(openMusts.map((c) => `**${c.title}** (${c.status}) — ${c.passCriteria}`)),
    "",
    "Pilot may proceed only if: " + p.passFailCriteria.slice(0, 6).join("; ") + "…",
    "",
    LINE,
  ].join("\n");
  return { intent: "tp_block_pilot", content, relatedBlockIds: [], relatedNetIds: [], actions: [] };
}

/** "Which risks have no test coverage?" */
export function generateTpRiskCoverage(project: Project, plan?: TestPlan): CopilotResponse {
  const p = resolve(project, plan);
  const risks = risksWithoutCoverage(project, p);
  const gaps = coverageGaps(p);
  const content = [
    "## Coverage gaps",
    "",
    "**Risks with no linked test case:**",
    risks.length === 0 ? "None — every risk is referenced by a test." : bullets(risks.map((r) => r.title)),
    "",
    "**Capabilities with no test cases:**",
    gaps.length === 0 ? "None." : bullets(gaps.map((g) => g.label)),
    "",
    LINE,
  ].join("\n");
  return { intent: "tp_risk_coverage", content, relatedBlockIds: [], relatedNetIds: [], actions: [] };
}

/** "What is the smallest test for battery, Wi-Fi, soil probe, enclosure?" */
export function generateTpSmallest(project: Project, plan?: TestPlan): CopilotResponse {
  const p = resolve(project, plan);
  const find = (re: RegExp) => p.testCases.find((c) => re.test(`${c.title} ${c.category}`));
  const wifi = find(/wi-?fi|rssi|connectivity/i);
  const soil = find(/soil/i);
  const enclosure = find(/enclosure|airflow|bias/i);
  const content = [
    "## Smallest useful test per area",
    "",
    bullets([
      `**Battery:** measure the 3.3V rail on USB power, then (future) run on a bench battery and log \`battery_percent\` + brownouts — no charger needed yet.`,
      wifi ? `**Wi-Fi:** ${wifi.title} — ${wifi.passCriteria}` : "**Wi-Fi:** log RSSI at the greenhouse spot before anything else.",
      soil ? `**Soil probe:** ${soil.title} — ${soil.passCriteria}` : "**Soil probe:** read dry vs wet and confirm the values separate.",
      enclosure ? `**Enclosure:** ${enclosure.title} — ${enclosure.passCriteria}` : "**Enclosure:** compare temp/RH inside vs a reference for an hour.",
    ]),
    "",
    LINE,
  ].join("\n");
  return { intent: "tp_smallest", content, relatedBlockIds: [], relatedNetIds: [], actions: [] };
}

/** "What failed tests should stop manufacturing?" */
export function generateTpStopManufacturing(project: Project, plan?: TestPlan): CopilotResponse {
  const p = resolve(project, plan);
  const failedMust = p.testCases.filter((c) => c.priority === "must" && c.status === "failed");
  const content = [
    "## Failed tests that should stop manufacturing",
    "",
    failedMust.length === 0 ? "No must-tests are currently failed. Do not manufacture until the pass/fail criteria are met, though." : bullets(failedMust.map((c) => `**${c.title}** — ${c.failCriteria}`)),
    "",
    "Any of these being unmet should stop a PCB/pilot batch:",
    numbered(p.passFailCriteria.slice(0, 8)),
    "",
    LINE,
  ].join("\n");
  return { intent: "tp_stop_manufacturing", content, relatedBlockIds: [], relatedNetIds: [], actions: [] };
}
