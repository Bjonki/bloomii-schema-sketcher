import { describe, expect, it } from "vitest";
import {
  OVERALL_CATEGORY_IDS,
  READINESS_CATEGORY_IDS,
  buildDefaultCockpitInput,
  buildExecutionPackManifest,
  computeCockpit,
  computeEngineeringBlockers,
  computeEngineeringCockpit,
  exportReadinessSummaryMarkdown,
  generateFullExecutionPackFiles,
} from "./index";

describe("engineering cockpit", () => {
  it("produces all 22 readiness categories with valid scores/statuses", () => {
    const cockpit = computeCockpit(buildDefaultCockpitInput());
    expect(cockpit.categories).toHaveLength(READINESS_CATEGORY_IDS.length);
    for (const id of READINESS_CATEGORY_IDS) {
      const c = cockpit.byId[id];
      expect(c).toBeDefined();
      expect(c.score).toBeGreaterThanOrEqual(0);
      expect(c.score).toBeLessThanOrEqual(100);
    }
  });

  it("never marks compliance pre-check as review_ready (awareness only)", () => {
    const cockpit = computeCockpit(buildDefaultCockpitInput());
    expect(cockpit.byId.compliance_precheck.status).not.toBe("review_ready");
  });

  it("flags a mains/relay block as a critical blocker", () => {
    const input = buildDefaultCockpitInput();
    input.project.blocks.push({
      id: "relay_out", name: "Relay Automation Output", category: "user_output", status: "required",
      priority: "must", zone: "power", x: 0, y: 0, width: 100, height: 60, ports: [],
      candidateComponents: [], riskLevel: "low", layoutHints: [], schematicHints: [], validationTags: [],
    });
    const { categories } = computeEngineeringCockpit(input);
    const blockers = computeEngineeringBlockers(categories, input);
    expect(blockers.some((b) => /mains\/relay/i.test(b.message) && b.severity === "critical")).toBe(true);
  });

  it("expert feedback is not_started with no sessions or feedback", () => {
    const cockpit = computeCockpit(buildDefaultCockpitInput());
    expect(cockpit.byId.expert_feedback.status).toBe("not_started");
  });

  it("ranks next hardware actions and always keeps the pilot guard", () => {
    const cockpit = computeCockpit(buildDefaultCockpitInput());
    expect(cockpit.nextActions.length).toBeGreaterThan(0);
    expect(cockpit.nextActions.some((a) => /pilot batch/i.test(a.title))).toBe(true);
  });
});

describe("cockpit exports", () => {
  it("readiness summary carries the not-manufacturing-ready disclaimer", () => {
    const md = exportReadinessSummaryMarkdown(buildDefaultCockpitInput());
    expect(md).toContain("NOT manufacturing-ready");
    expect(md).toContain("Module readiness");
  });

  it("full execution pack includes the newer-module artifacts and one readiness summary", () => {
    const files = generateFullExecutionPackFiles(buildDefaultCockpitInput());
    const names = files.map((f) => f.name);
    for (const n of ["requirements_traceability_matrix.md", "hardware_fmea.md", "electrical_budget_report.md", "compliance_precheck_report.md", "bringup_checklist.md", "readiness_summary.md"]) {
      expect(names).toContain(n);
    }
    expect(names.filter((n) => n === "readiness_summary.md")).toHaveLength(1);
  });

  it("manifest lists artifacts, blockers, next actions and a disclaimer", () => {
    const m = buildExecutionPackManifest(buildDefaultCockpitInput());
    expect(m.includedArtifacts.length).toBeGreaterThan(20);
    expect(m.disclaimer).toContain("NOT manufacturing-ready");
    expect(Array.isArray(m.blockers)).toBe(true);
    expect(Array.isArray(m.nextActions)).toBe(true);
    expect(OVERALL_CATEGORY_IDS.length).toBe(4);
  });
});
