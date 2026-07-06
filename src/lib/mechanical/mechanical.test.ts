import { describe, expect, it } from "vitest";
import { createDefaultBloomiiProject } from "@/data/defaultProject";
import {
  buildDefaultEnclosureConcept,
  buildDefaultMechanicalConstraints,
  buildDefaultMechanicalRisks,
  buildEnclosureZoneSvg,
  computeEnclosureZones,
  computeMechanicalReadiness,
  exportIndustrialDesignerHandoff,
  exportMechanicalConstraintsCsv,
  exportMechanicalRequirements,
  newMechanicalConstraint,
  summarizeMechanical,
  validateMechanical,
} from "./index";

describe("defaults", () => {
  it("are deterministic with unique ids", () => {
    const a = buildDefaultMechanicalConstraints();
    const b = buildDefaultMechanicalConstraints();
    expect(a).toEqual(b);
    expect(a.length).toBe(15);
    expect(new Set(a.map((c) => c.id)).size).toBe(a.length);
    expect(buildDefaultMechanicalRisks().length).toBe(7);
  });

  it("pre-links the airflow constraint to the temp sensor + PCB constraints", () => {
    const airflow = buildDefaultMechanicalConstraints().find((c) => c.category === "temp_humidity_airflow")!;
    expect(airflow.relatedBlockIds).toContain("temp_humidity");
    expect(airflow.relatedPcbConstraintIds).toContain("pcb_temp_airflow");
    expect(airflow.priority).toBe("must");
  });
});

describe("validation", () => {
  it("passes on the default (fully-planned) set", () => {
    const project = createDefaultBloomiiProject();
    const warnings = validateMechanical(buildDefaultEnclosureConcept(), buildDefaultMechanicalConstraints(), project);
    // Default set covers every plan → no critical warnings.
    expect(warnings.some((w) => w.severity === "critical")).toBe(false);
  });

  it("warns when the airflow plan is removed", () => {
    const project = createDefaultBloomiiProject();
    const constraints = buildDefaultMechanicalConstraints().filter((c) => c.category !== "temp_humidity_airflow");
    const warnings = validateMechanical(buildDefaultEnclosureConcept(), constraints, project);
    expect(warnings.some((w) => w.code === "no_airflow_plan" && w.severity === "critical")).toBe(true);
  });

  it("flags an over-claimed IP target on a prototype", () => {
    const project = createDefaultBloomiiProject();
    const concept = { ...buildDefaultEnclosureConcept(), ipTarget: "ip65_future" as const, conceptStage: "3d_printed_prototype" as const };
    const warnings = validateMechanical(concept, buildDefaultMechanicalConstraints(), project);
    expect(warnings.some((w) => w.code === "ip_target_too_high")).toBe(true);
  });
});

describe("readiness + summary", () => {
  it("summarizes and scores", () => {
    const project = createDefaultBloomiiProject();
    const constraints = buildDefaultMechanicalConstraints();
    const s = summarizeMechanical(constraints);
    expect(s.total).toBe(15);
    expect(s.must).toBeGreaterThan(0);
    const r = computeMechanicalReadiness(buildDefaultEnclosureConcept(), constraints, project);
    expect(r.score).toBeGreaterThanOrEqual(0);
    expect(r.score).toBeLessThanOrEqual(100);
  });
});

describe("zone diagram", () => {
  it("builds zones including the PCB outline and caution zone", () => {
    const zones = computeEnclosureZones(buildDefaultEnclosureConcept());
    expect(zones.some((z) => z.id === "z_board")).toBe(true);
    expect(zones.some((z) => z.caution)).toBe(true);
  });

  it("renders an SVG string", () => {
    const svg = buildEnclosureZoneSvg(buildDefaultEnclosureConcept());
    expect(svg).toContain("<svg");
    expect(svg).toContain("zone concept");
  });
});

describe("exports", () => {
  it("renders requirements, handoff and CSV", () => {
    const project = createDefaultBloomiiProject();
    const concept = buildDefaultEnclosureConcept();
    const constraints = buildDefaultMechanicalConstraints();
    expect(exportMechanicalRequirements(concept, constraints)).toContain("# Bloomii Mechanical / Enclosure Requirements");
    const handoff = exportIndustrialDesignerHandoff(concept, constraints, project);
    expect(handoff).toContain("# Bloomii MVP Enclosure / Mechanical Handoff");
    expect(handoff).toContain("## Antenna constraints");
    const csv = exportMechanicalConstraintsCsv(constraints);
    expect(csv.split("\r\n")[0]).toContain("Title");
    expect(csv.split("\r\n").length).toBe(constraints.length + 1);
  });

  it("creates a new constraint via factory", () => {
    const c = newMechanicalConstraint({ title: "Test", category: "mounting", priority: "must" });
    expect(c.title).toBe("Test");
    expect(c.status).toBe("open");
  });
});
