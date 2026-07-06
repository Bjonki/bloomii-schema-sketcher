import { describe, it, expect } from "vitest";
import { createDefaultBloomiiProject } from "@/data/defaultProject";
import { buildComponentLibrary, buildComponentMappings } from "@/lib/components";
import {
  DEFAULT_PCB_BOARD,
  DEFAULT_PCB_CONSTRAINTS,
  buildPcbConstraints,
  computeZones,
  constraintsLinkedToUnmapped,
  exportPcbConstraintsCsv,
  exportPcbConstraintsMarkdown,
  reconcilePcbConstraints,
  summarizePcbConstraints,
  validatePcbConstraints,
} from "@/lib/pcb";
import {
  generatePcbBadSensor,
  generatePcbCritical,
  generatePcbDesignerFirst,
  generatePcbOpen,
  generatePcbWifiFail,
} from "@/lib/copilot/pcbAdvisor";

const project = createDefaultBloomiiProject();
const constraints = buildPcbConstraints(project);

describe("default constraints", () => {
  it("has 20 constraints including the critical antenna/analog ones", () => {
    expect(DEFAULT_PCB_CONSTRAINTS.length).toBe(20);
    const ids = constraints.map((c) => c.id);
    expect(ids).toContain("pcb_antenna_keepout");
    expect(ids).toContain("pcb_soil_adc1");
    expect(ids).toContain("pcb_test_points");
  });
  it("annotates constraints with BOM references", () => {
    const antenna = constraints.find((c) => c.id === "pcb_antenna_keepout")!;
    expect(antenna.appliesToComponentIds).toContain("U1");
  });
  it("marks conformal coating as needs_expert_review", () => {
    expect(constraints.find((c) => c.id === "pcb_conformal_coating")?.status).toBe("needs_expert_review");
  });
});

describe("engine", () => {
  it("reconcile keeps status + notes edits", () => {
    const edited = constraints.map((c) => (c.id === "pcb_antenna_keepout" ? { ...c, status: "accepted" as const, notes: "done" } : c));
    const reconciled = reconcilePcbConstraints(project, edited);
    const a = reconciled.find((c) => c.id === "pcb_antenna_keepout")!;
    expect(a.status).toBe("accepted");
    expect(a.notes).toBe("done");
  });
  it("summarizes must-open, critical and expert-review counts", () => {
    const s = summarizePcbConstraints(constraints);
    expect(s.critical).toBeGreaterThan(0);
    expect(s.mustOpen).toBeGreaterThan(0);
    expect(s.needsExpertReview).toBeGreaterThan(0);
    expect(s.total).toBe(20);
  });
  it("links constraints to unmapped critical components", () => {
    const library = buildComponentLibrary();
    const mappings = buildComponentMappings(project, library); // esp32/regulator unselected by default
    const linked = constraintsLinkedToUnmapped(constraints, library, mappings);
    expect(linked.some((c) => c.id === "pcb_antenna_keepout")).toBe(true);
  });
  it("validation passes with the full default set + configured board", () => {
    const board = { ...DEFAULT_PCB_BOARD, enclosureConcept: "shelf" as const };
    const issues = validatePcbConstraints(constraints, board);
    expect(issues.find((i) => i.id === "no_antenna")).toBeUndefined();
    expect(issues.find((i) => i.id === "no_zone_map")).toBeUndefined();
  });
  it("warns when antenna constraint missing and enclosure unknown", () => {
    const withoutAntenna = constraints.filter((c) => c.category !== "rf_antenna");
    const issues = validatePcbConstraints(withoutAntenna, DEFAULT_PCB_BOARD);
    expect(issues.find((i) => i.id === "no_antenna")).toBeDefined();
    expect(issues.find((i) => i.id === "no_zone_map")).toBeDefined();
  });
  it("computes six board zones with an antenna keepout", () => {
    const zones = computeZones(DEFAULT_PCB_BOARD);
    expect(zones.length).toBe(6);
    expect(zones.some((z) => z.keepout)).toBe(true);
  });
});

describe("exports", () => {
  it("markdown has the 14 sections + disclaimer", () => {
    const md = exportPcbConstraintsMarkdown(project, constraints, DEFAULT_PCB_BOARD);
    for (const heading of [
      "# Bloomii PCB Layout Constraints",
      "## 1. Disclaimer",
      "## 3. Board zoning",
      "## 4. Critical constraints",
      "## 6. RF / antenna constraints",
      "## 13. Open questions for PCB designer",
      "## 14. Layout review checklist",
    ]) {
      expect(md).toContain(heading);
    }
  });
  it("CSV has the required columns", () => {
    const csv = exportPcbConstraintsCsv(project, constraints);
    expect(csv).toContain("ID,Category,Priority,Title,Applies To,Guidance,Verification,Status");
  });
});

describe("copilot pcb advisor", () => {
  it("answers all five PCB questions", () => {
    expect(generatePcbCritical(project, constraints).content).toMatch(/critical/i);
    expect(generatePcbDesignerFirst(project, constraints).content).toMatch(/know first/i);
    expect(generatePcbBadSensor(project, constraints).content).toMatch(/sensor readings/i);
    expect(generatePcbWifiFail(project, constraints).content).toMatch(/Wi-Fi/i);
    expect(generatePcbOpen(project, constraints).content).toMatch(/open/i);
  });
});
