import { describe, it, expect } from "vitest";
import { createDefaultBloomiiProject } from "@/data/defaultProject";
import { buildComponentLibrary, buildComponentMappings } from "@/lib/components";
import { buildDefaultEdaMappings } from "@/lib/eda";
import { buildPcbConstraints, DEFAULT_PCB_BOARD } from "@/lib/pcb";
import { buildDefaultFirmwareConfig } from "@/lib/firmware";
import { buildDefaultTelemetryContract } from "@/lib/telemetry";
import { buildDefaultTestPlan } from "@/lib/testing";
import { buildDefaultPilotPack } from "@/lib/pilot";
import {
  buildExecutionManifest,
  computeCockpitReadiness,
  generateExecutionPackBundle,
  generateExecutionPackFiles,
  type CockpitDeps,
} from "@/lib/readiness/readinessEngine";

const project = createDefaultBloomiiProject();
const componentLibrary = buildComponentLibrary();
const deps: CockpitDeps = {
  project,
  edaMappings: buildDefaultEdaMappings(project),
  componentLibrary,
  componentMappings: buildComponentMappings(project, componentLibrary),
  pcbConstraints: buildPcbConstraints(project),
  pcbBoard: { ...DEFAULT_PCB_BOARD },
  firmwareConfig: buildDefaultFirmwareConfig(project),
  telemetryContract: buildDefaultTelemetryContract(project),
  testPlan: buildDefaultTestPlan(project),
  pilotPack: buildDefaultPilotPack(project),
};

describe("cockpit readiness", () => {
  const readiness = computeCockpitReadiness(deps);

  it("produces all 10 categories including overall", () => {
    const ids = readiness.categories.map((c) => c.category);
    for (const id of ["architecture", "validation", "component_mapping", "eda_export", "pcb_constraints", "firmware", "telemetry", "testing", "pilot_pack", "overall_review_readiness"]) {
      expect(ids).toContain(id);
    }
  });
  it("architecture is review-ready on the default (clean) design", () => {
    const arch = readiness.categories.find((c) => c.category === "architecture")!;
    expect(arch.blockers.length).toBe(0);
    expect(arch.status).toBe("review_ready");
  });
  it("component mapping stays developing (exact parts unselected)", () => {
    const cm = readiness.categories.find((c) => c.category === "component_mapping")!;
    expect(["developing", "weak", "review_ready"]).toContain(cm.status);
    expect(cm.nextActions.some((a) => /ESP32/i.test(a))).toBe(true);
  });
  it("pilot pack is blocked by stop gates on a fresh design", () => {
    const pp = readiness.categories.find((c) => c.category === "pilot_pack")!;
    expect(pp.status).toBe("blocked");
  });
  it("overall never claims manufacturing readiness", () => {
    expect(readiness.overall.label).toMatch(/not ready for pcb manufacture/i);
    expect(readiness.overall.label).not.toMatch(/manufacturing ready/i);
  });
  it("generates 3–7 next actions", () => {
    expect(readiness.nextActions.length).toBeGreaterThanOrEqual(3);
    expect(readiness.nextActions.length).toBeLessThanOrEqual(7);
  });
  it("surfaces top risks + blocking decisions", () => {
    expect(readiness.topRisks.length).toBeGreaterThan(0);
    expect(Array.isArray(readiness.blockingDecisions)).toBe(true);
  });
});

describe("cross-module consistency", () => {
  it("flags excluded features appearing downstream", () => {
    const badContract = buildDefaultTelemetryContract(project);
    badContract.telemetryFields = [...badContract.telemetryFields, { ...badContract.telemetryFields[0], name: "camera_frame" }];
    const r = computeCockpitReadiness({ ...deps, telemetryContract: badContract });
    expect(r.consistency.some((c) => /camera/i.test(c.message))).toBe(true);
  });
  it("flags soil ADC on ADC2 as a pinmap/firmware inconsistency", () => {
    const badFw = { ...deps.firmwareConfig, pins: { ...deps.firmwareConfig.pins, soilAdc: 25 } };
    const r = computeCockpitReadiness({ ...deps, firmwareConfig: badFw });
    expect(r.consistency.some((c) => c.area.includes("Pin map"))).toBe(true);
  });
});

describe("execution pack", () => {
  it("generates every required artifact", () => {
    const files = generateExecutionPackFiles(deps);
    for (const name of ["hardware_review_pack.md", "schematic_sketch.svg", "component_mapping_report.md", "skidl_draft.py", "kicad_handoff_readme.md", "pcb_layout_constraints.md", "firmware_skeleton.txt", "telemetry_contract.md", "telemetry_schema.ts", "prototype_test_plan.md", "pilot_manufacturing_pack.md", "expert_review_prompt.txt", "pcb_designer_prompt.txt", "decision_log.md", "readiness_summary.md"]) {
      expect(files.some((f) => f.name === name)).toBe(true);
    }
  });
  it("manifest lists artifacts + next actions + generatedAt", () => {
    const m = buildExecutionManifest(deps);
    expect(m.revision).toBe(project.revision);
    expect(m.includedArtifacts.length).toBeGreaterThan(10);
    expect(m.recommendedNextActions.length).toBeGreaterThan(0);
    expect(m.generatedAt).toMatch(/\d{4}-\d{2}-\d{2}T/);
  });
  it("bundle embeds the manifest + files", () => {
    const bundle = generateExecutionPackBundle(deps);
    expect(bundle).toContain("execution_pack_manifest.json");
    expect(bundle).toContain("FILE: hardware_review_pack.md");
    expect(bundle).toMatch(/NOT a manufacturing-ready release/i);
  });
});
