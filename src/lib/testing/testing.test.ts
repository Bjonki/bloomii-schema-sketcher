import { describe, it, expect } from "vitest";
import { createDefaultBloomiiProject } from "@/data/defaultProject";
import {
  buildDefaultTestPlan,
  computeCoverageMatrix,
  coverageGaps,
  exportBenchBringupChecklist,
  exportGreenhouseFieldTestLogCsv,
  exportPilotReadinessChecklist,
  exportTestCasesCsv,
  exportTestPlanMarkdown,
  exportTestRunSheet,
  reconcileTestPlan,
  risksWithoutCoverage,
  summarizeTestPlan,
} from "@/lib/testing";
import {
  generateTpBeforePcb,
  generateTpBlockPilot,
  generateTpRiskCoverage,
  generateTpSmallest,
  generateTpStopManufacturing,
} from "@/lib/copilot/testPlanAdvisor";

const project = createDefaultBloomiiProject();
const plan = buildDefaultTestPlan(project);

describe("default test plan", () => {
  it("has five phases in order", () => {
    expect(plan.testPhases.map((p) => p.stage)).toEqual(["module_prototype", "pcb_bringup", "enclosure_test", "greenhouse_test", "pilot_precheck"]);
  });
  it("links every case to a phase", () => {
    for (const c of plan.testCases) expect(plan.testPhases.some((p) => p.id === c.phase)).toBe(true);
    const linked = plan.testPhases.flatMap((p) => p.testCaseIds);
    expect(linked.length).toBe(plan.testCases.length);
  });
  it("includes the module + PCB + greenhouse anchor cases", () => {
    const ids = plan.testCases.map((c) => c.id);
    expect(ids).toContain("tc_m_boot");
    expect(ids).toContain("tc_p_3v3");
    expect(ids).toContain("tc_g_7day");
  });
  it("has 13 pilot readiness criteria + required equipment", () => {
    expect(plan.pilotReadinessCriteria.length).toBe(13);
    expect(plan.requiredEquipment.some((e) => /multimeter/i.test(e))).toBe(true);
  });
});

describe("coverage engine", () => {
  it("computes a matrix with counts for covered capabilities", () => {
    const m = computeCoverageMatrix(plan);
    expect(m.columns.length).toBe(5);
    const wifi = m.rows.find((r) => r.id === "wifi_connectivity")!;
    expect(wifi.total).toBeGreaterThan(0);
  });
  it("has no coverage gaps in the default plan", () => {
    expect(coverageGaps(plan).length).toBe(0);
  });
  it("links most risks to at least one test", () => {
    const uncovered = risksWithoutCoverage(project, plan);
    expect(uncovered.length).toBeLessThan(project.risks.length);
  });
});

describe("summary + reconcile", () => {
  it("summarizes status counts", () => {
    const s = summarizeTestPlan(plan);
    expect(s.total).toBe(plan.testCases.length);
    expect(s.mustNotPassed).toBeGreaterThan(0);
  });
  it("reconcile keeps per-case status edits", () => {
    const edited = { ...plan, testCases: plan.testCases.map((c) => (c.id === "tc_m_boot" ? { ...c, status: "passed" as const, notes: "ok" } : c)) };
    const reconciled = reconcileTestPlan(project, edited);
    const boot = reconciled.testCases.find((c) => c.id === "tc_m_boot")!;
    expect(boot.status).toBe("passed");
    expect(boot.notes).toBe("ok");
  });
});

describe("exports", () => {
  it("plan markdown has phases + coverage + safety", () => {
    const md = exportTestPlanMarkdown(plan);
    expect(md).toContain("# Bloomii Prototype Test Plan");
    expect(md).toContain("Phase 1:");
    expect(md).toContain("## Coverage matrix");
    expect(md).toContain("No mains-voltage testing.");
  });
  it("cases CSV has the header columns", () => {
    expect(exportTestCasesCsv(plan)).toContain("ID,Phase,Title,Category,Priority");
  });
  it("run sheet has fill-in fields per case", () => {
    const rs = exportTestRunSheet(plan);
    expect(rs).toContain("Firmware version");
    expect(rs).toContain("☐ Pass");
  });
  it("pilot readiness + bench + field log render", () => {
    expect(exportPilotReadinessChecklist(plan)).toMatch(/proceed only if/i);
    expect(exportBenchBringupChecklist(plan)).toContain("tc_p_");
    expect(exportGreenhouseFieldTestLogCsv(plan)).toContain("Soil status");
  });
});

describe("copilot test plan advisor", () => {
  it("answers all five test questions", () => {
    expect(generateTpBeforePcb(project, plan).content).toMatch(/before committing to a PCB/i);
    expect(generateTpBlockPilot(project, plan).content).toMatch(/pilot readiness/i);
    expect(generateTpRiskCoverage(project, plan).content).toMatch(/Coverage gaps/i);
    expect(generateTpSmallest(project, plan).content).toMatch(/Smallest/i);
    expect(generateTpStopManufacturing(project, plan).content).toMatch(/stop manufacturing/i);
  });
});
