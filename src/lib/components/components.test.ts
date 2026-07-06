import { describe, it, expect } from "vitest";
import { createDefaultBloomiiProject } from "@/data/defaultProject";
import {
  DEFAULT_COMPONENT_LIBRARY,
  buildComponentLibrary,
  buildComponentMappings,
  evaluateComponentReadiness,
  exportComponentMappingCsv,
  exportComponentMappingSection,
  generateComponentReviewQuestions,
  mappingForBlock,
  reconcileComponentMappings,
  refreshMapping,
  summarizeComponentMapping,
} from "@/lib/components";
import {
  generateComponentsBlocking,
  generateComponentsExactParts,
  generateComponentsExpertQuestions,
  generateComponentsPrototypeRisk,
  generateComponentsVague,
} from "@/lib/copilot/componentAdvisor";

const project = createDefaultBloomiiProject();
const library = buildComponentLibrary();
const mappings = buildComponentMappings(project, library);

describe("component library", () => {
  it("has entries for the key candidate families", () => {
    const ids = DEFAULT_COMPONENT_LIBRARY.map((e) => e.id);
    for (const id of ["esp32_wroom", "usbc_receptacle", "reg_3v3", "sht3x", "aht20", "bme280", "bh1750", "veml7700", "soil_cap_probe", "soil_connector", "status_led", "pair_button", "debug_header", "test_points", "esd_protection"]) {
      expect(ids).toContain(id);
    }
  });
  it("marks critical parts as exact-part-required", () => {
    for (const id of ["esp32_wroom", "usbc_receptacle", "reg_3v3", "sht3x"]) {
      expect(DEFAULT_COMPONENT_LIBRARY.find((e) => e.id === id)?.exactPartRequiredBeforePcb).toBe(true);
    }
  });
});

describe("mapping engine", () => {
  it("builds one mapping per non-note block with candidate suggestions", () => {
    const nonNote = project.blocks.filter((b) => b.category !== "note");
    expect(mappings.length).toBe(nonNote.length);
    expect(mappingForBlock(mappings, "temp_humidity")?.candidateEntryIds).toEqual(["sht3x", "aht20", "bme280"]);
  });
  it("auto-selects simple commercial parts but leaves exact-required parts unselected", () => {
    expect(mappingForBlock(mappings, "status_led")?.selectedEntryId).toBe("status_led");
    expect(mappingForBlock(mappings, "esp32")?.selectedEntryId).toBeUndefined();
    expect(mappingForBlock(mappings, "regulator")?.selectedEntryId).toBeUndefined();
  });
  it("reconcile keeps user selections by block", () => {
    const edited = mappings.map((m) => (m.blockId === "esp32" ? { ...m, selectedEntryId: "esp32_wroom" } : m));
    const reconciled = reconcileComponentMappings(project, library, edited);
    expect(mappingForBlock(reconciled, "esp32")?.selectedEntryId).toBe("esp32_wroom");
  });
  it("refresh recomputes confidence from the selected entry", () => {
    const lib = library.map((e) => (e.id === "esp32_wroom" ? { ...e, selectionStatus: "selected" as const } : e));
    const m = refreshMapping(project, lib, { ...mappingForBlock(mappings, "esp32")!, selectedEntryId: "esp32_wroom" });
    expect(m.mappingConfidence).toBe("high");
  });
});

describe("selection rules", () => {
  const issues = evaluateComponentReadiness(project, library, mappings);
  it("errors on unselected ESP32, USB-C footprint, regulator and soil connector", () => {
    const ids = issues.filter((i) => i.severity === "error").map((i) => i.id);
    expect(ids).toContain("esp32_unselected");
    expect(ids).toContain("usbc_no_footprint");
    expect(ids).toContain("regulator_unselected");
    expect(ids).toContain("soil_connector_no_footprint");
  });
  it("treats an unmapped optional light sensor as a warning, not an error", () => {
    const light = issues.find((i) => i.id === "light_optional_unmapped");
    expect(light?.severity).toBe("warning");
  });
  it("summarizes critical selection state", () => {
    const summary = summarizeComponentMapping(project, library, mappings);
    expect(summary.criticalComponentsTotal).toBeGreaterThan(0);
    expect(summary.exactPartsMissing).toBeGreaterThan(0);
  });
  it("generates six review questions per high-risk mapping", () => {
    const q = generateComponentReviewQuestions(project, library, mappings);
    expect(q.length).toBeGreaterThan(0);
    expect(q[0].questions).toHaveLength(6);
  });
});

describe("exports", () => {
  it("CSV has the required columns + disclaimer header", () => {
    const csv = exportComponentMappingCsv(project, library, mappings);
    expect(csv.split(/\r?\n/)[0]).toMatch(/^# /);
    expect(csv).toContain("Block,Role,Selected Candidate,Manufacturer,Part Family,KiCad Symbol,KiCad Footprint,SKiDL Library,SKiDL Part,Maturity,Risk,Exact Part Required,Status,Warnings,Notes");
  });
  it("markdown section renders a table and review questions", () => {
    const md = exportComponentMappingSection(project, library, mappings);
    expect(md).toContain("## 15b. Component Library Mapping");
    expect(md).toContain("| Block | Role | Selected candidate |");
  });
});

describe("copilot component advisor", () => {
  it("lists blocking components", () => {
    const res = generateComponentsBlocking(project, library, mappings);
    expect(res.content).toMatch(/blocking PCB Rev 0\.1/i);
    expect(res.content).toMatch(/ESP32|regulator|USB-C|soil/i);
  });
  it("flags vague mappings and exact parts", () => {
    expect(generateComponentsVague(project, library, mappings).content).toMatch(/vague/i);
    expect(generateComponentsExactParts(project, library, mappings).content).toMatch(/before KiCad/i);
  });
  it("answers prototype risk and expert questions", () => {
    expect(generateComponentsPrototypeRisk(project, library, mappings).content).toMatch(/prototype/i);
    expect(generateComponentsExpertQuestions(project, library, mappings).content).toMatch(/engineer/i);
  });
});
