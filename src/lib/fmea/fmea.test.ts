import { describe, expect, it } from "vitest";
import {
  buildDefaultBloomiiFmea,
  buildHeatmap,
  computeCriticality,
  computeFmeaReadiness,
  computeRpn,
  coverageSummary,
  exportFmeaCsv,
  exportFmeaMarkdown,
  exportTestCoverageGaps,
  fmeaBlocksPilot,
  newFmeaItem,
  sortByRpn,
  summarizeFmea,
  testCoverageGaps,
} from "./index";

describe("scoring", () => {
  it("computes RPN as S*O*D", () => {
    expect(computeRpn(8, 5, 5)).toBe(200);
    expect(computeRpn(7, 4, 3)).toBe(84);
  });

  it("bands criticality per the rules", () => {
    expect(computeCriticality(8, 5, 5)).toBe("critical"); // rpn 200
    expect(computeCriticality(9, 1, 6)).toBe("critical"); // sev>=9 && det>=6
    expect(computeCriticality(6, 5, 5)).toBe("high"); // rpn 150
    expect(computeCriticality(5, 4, 4)).toBe("medium"); // rpn 80
    expect(computeCriticality(2, 2, 2)).toBe("low"); // rpn 8
  });
});

describe("default FMEA", () => {
  it("is deterministic with unique codes", () => {
    const a = buildDefaultBloomiiFmea();
    const b = buildDefaultBloomiiFmea();
    expect(a).toEqual(b);
    expect(a.length).toBeGreaterThanOrEqual(19);
    const codes = new Set(a.map((i) => i.fmeaCode));
    expect(codes.size).toBe(a.length);
    expect(codes.has("FMEA-PWR-001")).toBe(true);
    expect(codes.has("FMEA-SCOPE-002")).toBe(true);
  });

  it("precomputes rpn + criticality consistently", () => {
    for (const i of buildDefaultBloomiiFmea()) {
      expect(i.rpn).toBe(computeRpn(i.severity, i.occurrence, i.detection));
      expect(i.criticality).toBe(computeCriticality(i.severity, i.occurrence, i.detection));
    }
  });

  it("links soil-ADC and automation items to real ids", () => {
    const items = buildDefaultBloomiiFmea();
    const soil = items.find((i) => i.fmeaCode === "FMEA-SOIL-003")!;
    expect(soil.linkedPcbConstraintIds).toContain("pcb_soil_analog_protection");
    const automation = items.find((i) => i.fmeaCode === "FMEA-SCOPE-002")!;
    expect(automation.severity).toBe(9);
    expect(automation.linkedRequirementIds).toContain("req_excl_004");
  });
});

describe("engine", () => {
  it("sorts by RPN descending", () => {
    const sorted = sortByRpn(buildDefaultBloomiiFmea());
    for (let i = 1; i < sorted.length; i++) expect(sorted[i - 1].rpn).toBeGreaterThanOrEqual(sorted[i].rpn);
  });

  it("summarizes and finds test gaps", () => {
    const items = buildDefaultBloomiiFmea();
    const s = summarizeFmea(items);
    expect(s.total).toBe(items.length);
    expect(s.critical + s.high + s.medium + s.low).toBe(items.length);
    expect(testCoverageGaps(items).every((i) => i.linkedTestCaseIds.length === 0)).toBe(true);
  });

  it("computes readiness and pilot blockers", () => {
    const items = buildDefaultBloomiiFmea();
    const r = computeFmeaReadiness(items);
    expect(r.score).toBeGreaterThanOrEqual(0);
    expect(r.score).toBeLessThanOrEqual(100);
    expect(typeof r.blocksPilot).toBe("boolean");
    expect(fmeaBlocksPilot(items).length).toBeGreaterThanOrEqual(0);
  });

  it("creates a new item with recomputed score", () => {
    const items = buildDefaultBloomiiFmea();
    const created = newFmeaItem(items, { severity: 8, occurrence: 5, detection: 5, fmeaCode: "FMEA-GEN-001" });
    expect(created.rpn).toBe(200);
    expect(created.criticality).toBe("critical");
  });
});

describe("coverage + heatmap", () => {
  it("computes coverage percentages", () => {
    const cov = coverageSummary(buildDefaultBloomiiFmea());
    expect(cov.testCoveragePct).toBeGreaterThan(0);
    expect(cov.testCoveragePct).toBeLessThanOrEqual(100);
  });

  it("buckets items into a 10x10 heatmap", () => {
    const items = buildDefaultBloomiiFmea();
    const hm = buildHeatmap(items);
    expect(hm.severities.length).toBe(10);
    expect(hm.occurrences.length).toBe(10);
    const totalInCells = hm.cells.reduce((a, c) => a + c.count, 0);
    expect(totalInCells).toBe(items.length);
  });
});

describe("exports", () => {
  it("renders markdown, csv and gaps", () => {
    const items = buildDefaultBloomiiFmea();
    expect(exportFmeaMarkdown(items)).toContain("# Bloomii Hardware FMEA");
    const csv = exportFmeaCsv(items);
    expect(csv.split("\r\n")[0]).toContain("Code");
    expect(csv.split("\r\n").length).toBe(items.length + 1);
    expect(exportTestCoverageGaps(items)).toContain("FMEA Test Coverage Gaps");
  });
});
