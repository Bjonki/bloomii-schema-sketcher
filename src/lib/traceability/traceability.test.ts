import { describe, expect, it } from "vitest";
import { createDefaultBloomiiProject } from "@/data/defaultProject";
import { buildDefaultTelemetryContract } from "@/lib/telemetry";
import { buildDefaultTestPlan } from "@/lib/testing";
import { buildPcbConstraints } from "@/lib/pcb";
import {
  buildDefaultBloomiiRequirements,
  computeAllGaps,
  computeCoverageSummary,
  computeRequirementCoverage,
  exportTraceabilityMatrixCsv,
  exportTraceabilityMatrixMarkdown,
  suggestAllLinks,
  type TraceabilityContext,
} from "./index";

function ctx(): TraceabilityContext {
  const project = createDefaultBloomiiProject();
  return {
    project,
    telemetryContract: buildDefaultTelemetryContract(project),
    testPlan: buildDefaultTestPlan(project),
    pcbConstraints: buildPcbConstraints(project),
  };
}

describe("default requirements", () => {
  it("is deterministic and well-formed", () => {
    const a = buildDefaultBloomiiRequirements();
    const b = buildDefaultBloomiiRequirements();
    expect(a).toEqual(b);
    expect(a.length).toBeGreaterThanOrEqual(28);
    const codes = new Set(a.map((r) => r.requirementCode));
    expect(codes.size).toBe(a.length); // unique codes
    expect(codes.has("REQ-PWR-001")).toBe(true);
    expect(codes.has("REQ-EXCL-006")).toBe(true);
  });

  it("has unique ids", () => {
    const reqs = buildDefaultBloomiiRequirements();
    const ids = new Set(reqs.map((r) => r.id));
    expect(ids.size).toBe(reqs.length);
  });
});

describe("coverage", () => {
  it("gives must power requirements strong implementation coverage", () => {
    const c = ctx();
    const reqs = buildDefaultBloomiiRequirements();
    const pwr = reqs.find((r) => r.requirementCode === "REQ-PWR-001")!;
    const cov = computeRequirementCoverage(pwr, c, []);
    expect(cov.implementationCoverage).not.toBe("none");
    expect(cov.overallCoverageScore).toBeGreaterThan(50);
  });

  it("verifies scope exclusions on the default (exclusion-clean) design", () => {
    const c = ctx();
    const reqs = buildDefaultBloomiiRequirements();
    const excl = reqs.filter((r) => r.category === "scope_exclusion");
    for (const r of excl) {
      const cov = computeRequirementCoverage(r, c, []);
      expect(cov.exclusionVerified).toBe(true);
      expect(cov.overallCoverageScore).toBe(100);
    }
  });

  it("flags a broken exclusion when a forbidden feature is added as a required block", () => {
    const c = ctx();
    c.project.blocks.push({
      id: "camera_block",
      name: "Camera Module",
      category: "sensor",
      status: "required",
      priority: "must",
      zone: "sensor",
      x: 0,
      y: 0,
      width: 100,
      height: 60,
      ports: [],
      candidateComponents: [],
      riskLevel: "low",
      layoutHints: [],
      schematicHints: [],
      validationTags: [],
    });
    const reqs = buildDefaultBloomiiRequirements();
    const camReq = reqs.find((r) => r.requirementCode === "REQ-EXCL-001")!;
    const cov = computeRequirementCoverage(camReq, c, []);
    expect(cov.exclusionVerified).toBe(false);
  });
});

describe("summary + gaps", () => {
  it("computes a coverage summary", () => {
    const c = ctx();
    const reqs = buildDefaultBloomiiRequirements();
    const s = computeCoverageSummary(reqs, c, []);
    expect(s.totalRequirements).toBe(reqs.length);
    expect(s.mustCovered).toBeGreaterThan(0);
    expect(s.exclusionsVerified).toBe(s.exclusionsTotal);
  });

  it("produces gaps sorted by severity", () => {
    const c = ctx();
    const reqs = buildDefaultBloomiiRequirements();
    const gaps = computeAllGaps(reqs, c, []);
    const order = { critical: 0, error: 1, warning: 2, info: 3 } as const;
    for (let i = 1; i < gaps.length; i++) {
      expect(order[gaps[i].severity]).toBeGreaterThanOrEqual(order[gaps[i - 1].severity]);
    }
  });
});

describe("suggestions", () => {
  it("suggests links that are not already present", () => {
    const c = ctx();
    const reqs = buildDefaultBloomiiRequirements();
    const suggestions = suggestAllLinks(reqs, c, []);
    expect(suggestions.length).toBeGreaterThan(0);
    // Suggestions must reference a real requirement.
    const ids = new Set(reqs.map((r) => r.id));
    for (const s of suggestions) expect(ids.has(s.requirementId)).toBe(true);
  });
});

describe("exports", () => {
  it("renders markdown with required sections", () => {
    const c = ctx();
    const reqs = buildDefaultBloomiiRequirements();
    const md = exportTraceabilityMatrixMarkdown(c, reqs, []);
    expect(md).toContain("# Bloomii Hardware Requirements Traceability Matrix");
    expect(md).toContain("## Coverage summary");
    expect(md).toContain("## Scope exclusion verification");
    expect(md).toContain("## Recommended next actions");
    expect(md).not.toContain("manufacturing-ready schematic\n"); // disclaimer says NOT ready
  });

  it("renders a CSV with a header row per requirement", () => {
    const c = ctx();
    const reqs = buildDefaultBloomiiRequirements();
    const csv = exportTraceabilityMatrixCsv(c, reqs, []);
    const rows = csv.split("\r\n");
    expect(rows[0]).toContain("Requirement code");
    expect(rows.length).toBe(reqs.length + 1);
  });
});
