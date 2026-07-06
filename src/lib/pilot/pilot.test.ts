import { describe, it, expect } from "vitest";
import { createDefaultBloomiiProject } from "@/data/defaultProject";
import { buildComponentLibrary, buildComponentMappings } from "@/lib/components";
import { buildPcbConstraints } from "@/lib/pcb";
import { buildDefaultFirmwareConfig } from "@/lib/firmware";
import { buildDefaultTelemetryContract } from "@/lib/telemetry";
import { buildDefaultTestPlan } from "@/lib/testing";
import {
  blockingGates,
  bomReadinessWarnings,
  buildBomPack,
  buildDefaultPilotPack,
  computePilotReadiness,
  evaluateRiskGates,
  exportCompletePilotPackBundle,
  exportDeviceRegistryCsv,
  exportPilotBomCsv,
  exportPilotManufacturingPackMarkdown,
  reconcilePilotPack,
  type PilotDeps,
} from "@/lib/pilot";
import {
  generatePpFixBeforeMoney,
  generatePpIncomplete,
  generatePpReady5Board,
  generatePpReadyPilot,
  generatePpStopGates,
  generatePpSupportProblems,
} from "@/lib/copilot/pilotAdvisor";

const project = createDefaultBloomiiProject();
const componentLibrary = buildComponentLibrary();
const componentMappings = buildComponentMappings(project, componentLibrary);
const deps: PilotDeps = {
  project,
  componentLibrary,
  componentMappings,
  pcbConstraints: buildPcbConstraints(project),
  firmwareConfig: buildDefaultFirmwareConfig(project),
  telemetryContract: buildDefaultTelemetryContract(project),
  testPlan: buildDefaultTestPlan(project),
};
const pack = buildDefaultPilotPack(project);
const input = { intent: "pp_ready_5board" as const, project, validation: [], componentLibrary, componentMappings, pilotPack: pack, testPlan: deps.testPlan };

describe("default pilot pack", () => {
  it("defaults to a 5-unit bench batch with 17 mfg files + 14 required inputs", () => {
    expect(pack.batchPurpose).toBe("bench_bringup_5_units");
    expect(pack.intendedBatchSize).toBe(5);
    expect(pack.manufacturingFiles.length).toBe(17);
    expect(pack.requiredInputs.length).toBe(14);
    expect(pack.qaProcedure.length).toBe(17);
  });
  it("has 14 stop gates + 6 caution gates", () => {
    expect(pack.riskGates.filter((g) => g.category === "stop").length).toBe(14);
    expect(pack.riskGates.filter((g) => g.category === "caution").length).toBe(6);
  });
  it("reconcile keeps checklist + gate edits", () => {
    const edited = {
      ...pack,
      requiredInputs: pack.requiredInputs.map((r) => (r.id === "ri_bom" ? { ...r, provided: true } : r)),
      riskGates: pack.riskGates.map((g) => (g.id === "gate_no_schematic_review" ? { ...g, status: "go" as const } : g)),
    };
    const reconciled = reconcilePilotPack(project, edited);
    expect(reconciled.requiredInputs.find((r) => r.id === "ri_bom")?.provided).toBe(true);
    expect(reconciled.riskGates.find((g) => g.id === "gate_no_schematic_review")?.status).toBe("go");
  });
});

describe("readiness engine", () => {
  it("builds a BOM pack from mappings", () => {
    const bom = buildBomPack(deps);
    expect(bom.length).toBe(componentMappings.length);
    // Fresh design: exact-required parts unselected → placeholder MPNs present.
    expect(bom.some((b) => /TODO/i.test(b.manufacturerPartNumber))).toBe(true);
  });
  it("warns about exact parts on a fresh design", () => {
    expect(bomReadinessWarnings(deps).length).toBeGreaterThan(0);
  });
  it("auto-evaluates gates (fresh design blocks the pilot)", () => {
    const gates = evaluateRiskGates(deps, pack.riskGates);
    expect(blockingGates(gates).length).toBeGreaterThan(0);
    // A test-backed gate becomes 'go' when its case passes.
    const passed = { ...deps, testPlan: { ...deps.testPlan, testCases: deps.testPlan.testCases.map((c) => (c.id === "tc_p_3v3" ? { ...c, status: "passed" as const } : c)) } };
    const g = evaluateRiskGates(passed, pack.riskGates).find((x) => x.id === "gate_3v3_unstable");
    expect(g?.status).toBe("go");
  });
  it("computes 9 readiness categories with a total", () => {
    const r = computePilotReadiness(deps, pack);
    expect(r.categories.length).toBe(9);
    expect(r.label).toMatch(/not commercial readiness/i);
    expect(typeof r.total).toBe("number");
  });
});

describe("exports", () => {
  it("master pack markdown has readiness + gates + do-not-manufacture", () => {
    const md = exportPilotManufacturingPackMarkdown(pack, deps);
    expect(md).toContain("# Bloomii Pilot Manufacturing Pack");
    expect(md).toContain("Do not manufacture a pilot quantity until");
    expect(md).toContain("## Risk gates");
    expect(md).toContain("not a commercial mass-production pack");
  });
  it("device registry CSV has the columns", () => {
    expect(exportDeviceRegistryCsv(pack)).toContain("device_id,pcb_revision,firmware_version");
  });
  it("BOM CSV has do-not-substitute column", () => {
    expect(exportPilotBomCsv(pack, deps)).toContain("Do Not Substitute");
  });
  it("complete bundle concatenates all pilot documents", () => {
    const bundle = exportCompletePilotPackBundle(pack, deps);
    for (const name of ["pilot_manufacturing_pack.md", "assembly_instructions.md", "qa_checklist.md", "pilot_bom_template.csv", "pilot_support_script.md"]) {
      expect(bundle).toContain(`FILE: ${name}`);
    }
  });
});

describe("copilot pilot advisor", () => {
  it("answers all six pilot questions", () => {
    expect(generatePpReady5Board(input).content).toMatch(/5-board/i);
    expect(generatePpReadyPilot(input).content).toMatch(/pilot units/i);
    expect(generatePpStopGates(input).content).toMatch(/stop gates/i);
    expect(generatePpIncomplete(input).content).toMatch(/Incomplete/i);
    expect(generatePpFixBeforeMoney(input).content).toMatch(/spending money/i);
    expect(generatePpSupportProblems(input).content).toMatch(/support problems/i);
  });
});
