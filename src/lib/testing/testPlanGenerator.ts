import type { Project } from "@/types/schema";
import type { TestCase, TestPlan, TestStatus } from "./testTypes";
import { buildDefaultTestPlan } from "./defaultBloomiiTestPlan";
import { computeCoverageMatrix } from "./testCoverageEngine";

/** Status counts for the summary cards. */
export interface TestPlanSummary {
  total: number;
  passed: number;
  failed: number;
  blocked: number;
  notStarted: number;
  mustNotPassed: number;
  failedMust: number;
}

/** Summarise a plan's status. */
export function summarizeTestPlan(plan: TestPlan): TestPlanSummary {
  const by = (s: TestStatus) => plan.testCases.filter((c) => c.status === s).length;
  const musts = plan.testCases.filter((c) => c.priority === "must");
  return {
    total: plan.testCases.length,
    passed: by("passed"),
    failed: by("failed"),
    blocked: by("blocked"),
    notStarted: by("not_started"),
    mustNotPassed: musts.filter((c) => c.status !== "passed" && c.status !== "deferred").length,
    failedMust: musts.filter((c) => c.status === "failed").length,
  };
}

/**
 * Reconcile a stored plan with the project + defaults: keep per-case status/
 * notes/owner edits by id, refresh case content + coverage from defaults.
 */
export function reconcileTestPlan(project: Project, existing: TestPlan): TestPlan {
  const defaults = buildDefaultTestPlan(project);
  const prevById = new Map(existing.testCases.map((c) => [c.id, c]));
  const testCases = defaults.testCases.map((def) => {
    const prev = prevById.get(def.id);
    return prev ? { ...def, status: prev.status, notes: prev.notes, owner: prev.owner } : def;
  });
  // Keep any user-added cases not in defaults.
  for (const c of existing.testCases) if (!defaults.testCases.some((d) => d.id === c.id)) testCases.push(c);
  const plan: TestPlan = {
    ...defaults,
    revision: project.revision,
    testCases,
    openIssues: existing.openIssues,
    notes: existing.notes,
  };
  // Re-link phases + coverage.
  for (const phase of plan.testPhases) phase.testCaseIds = testCases.filter((c) => c.phase === phase.id).map((c) => c.id);
  plan.coverageMatrix = computeCoverageMatrix(plan);
  return plan;
}

/** Build a new blank test case attached to a phase. */
export function newTestCase(phaseId: string): TestCase {
  const id = `tc_custom_${Date.now().toString(36)}`;
  return {
    id,
    title: "New test case",
    category: "visual_inspection",
    phase: phaseId,
    priority: "should",
    relatedBlocks: [],
    relatedRisks: [],
    purpose: "",
    setup: "",
    equipment: [],
    steps: [],
    dataToRecord: [],
    passCriteria: "",
    failCriteria: "",
    expectedDuration: "15–30 min",
    owner: "Founder",
    status: "not_started",
    notes: "",
  };
}

export { buildDefaultTestPlan };
