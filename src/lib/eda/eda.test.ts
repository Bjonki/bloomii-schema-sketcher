import { describe, it, expect } from "vitest";
import { createDefaultBloomiiProject } from "@/data/defaultProject";
import {
  buildDefaultEdaMappings,
  buildEdaNets,
  computeEdaReadiness,
  exportComponentMappingReport,
  exportEdaNetlistCsv,
  exportKicadExperimentalSchematic,
  exportKicadHandoffReadme,
  exportKicadScaffoldBundle,
  exportKicadScaffoldFiles,
  exportSkidlDraft,
  mappingCompleteness,
  mappingForBlock,
  reconcileEdaMappings,
  runEdaValidation,
  EDA_DISCLAIMER,
} from "@/lib/eda";

const project = createDefaultBloomiiProject();
const mappings = buildDefaultEdaMappings(project);

describe("component mapping", () => {
  it("creates one mapping per non-note block with deterministic ids", () => {
    const nonNote = project.blocks.filter((b) => b.category !== "note");
    expect(mappings.length).toBe(nonNote.length);
    expect(mappingForBlock(mappings, "esp32")?.id).toBe("map_esp32");
  });

  it("keeps ESP32 as a medium-confidence candidate and regulator unmapped", () => {
    expect(mappingForBlock(mappings, "esp32")?.mappingConfidence).toBe("medium");
    expect(mappingForBlock(mappings, "regulator")?.mappingConfidence).toBe("unmapped");
  });

  it("anchors mappings to BOM references where available", () => {
    expect(mappingForBlock(mappings, "esp32")?.componentId).toBe("U1");
    expect(mappingForBlock(mappings, "usb_power")?.componentId).toBe("J1");
  });

  it("reconcile keeps human edits by id", () => {
    const edited = mappings.map((m) => (m.id === "map_regulator" ? { ...m, mappingConfidence: "verified" as const } : m));
    const reconciled = reconcileEdaMappings(project, edited);
    expect(mappingForBlock(reconciled, "regulator")?.mappingConfidence).toBe("verified");
  });
});

describe("SKiDL draft", () => {
  const draft = exportSkidlDraft(project, mappings);
  it("carries the honesty disclaimer and KiCad tool setup", () => {
    expect(draft).toContain(EDA_DISCLAIMER);
    expect(draft).toContain("from skidl import *");
    expect(draft).toContain("set_default_tool(KICAD)");
  });
  it("declares the canonical nets", () => {
    for (const net of ["USB_5V", "VBUS_PROTECTED", "3V3", "GND", "I2C_SDA", "SOIL_ADC_FILTERED", "BOOT_IO0"]) {
      expect(draft).toContain(`Net("${net}")`);
    }
  });
  it("emits a real Part(...) for the mapped ESP32 and a comment for the unmapped regulator", () => {
    expect(draft).toContain('Part("RF_Module", "ESP32-WROOM-32"');
    expect(draft).toMatch(/# .*regulator.*UNMAPPED/i);
  });
  it("keeps ERC/netlist as placeholders and warns about ADC1", () => {
    expect(draft).toContain("# ERC()");
    expect(draft).toContain("# generate_netlist()");
    expect(draft).toMatch(/ADC1/);
  });
});

describe("netlist", () => {
  it("resolves references and pins per net", () => {
    const nets = buildEdaNets(project, mappings);
    const i2c = nets.find((n) => n.name === "I2C_SDA");
    expect(i2c?.connectedReferences).toContain("U1");
    expect(i2c?.warnings.join(" ")).toMatch(/pull-up/i);
  });
  it("csv includes the disclaimer header and net rows", () => {
    const csv = exportEdaNetlistCsv(project, mappings);
    expect(csv.startsWith("# " + EDA_DISCLAIMER)).toBe(true);
    expect(csv).toContain("I2C_SDA");
  });
});

describe("component mapping report", () => {
  const md = exportComponentMappingReport(project, mappings);
  it("is a markdown table with the required columns", () => {
    expect(md).toContain("| Block | Component role | Candidate part | KiCad symbol | KiCad footprint | SKiDL library/part | Confidence | Warnings |");
    expect(md).toContain("ESP32 Module");
  });
  it("lists unmapped open items", () => {
    expect(md).toMatch(/Unmapped:/);
  });
});

describe("kicad scaffold", () => {
  it("readme is a scaffold, not a final design, and lists the 10 open items", () => {
    const readme = exportKicadHandoffReadme(project, mappings);
    expect(readme).toContain("not a final KiCad design");
    expect(readme).toContain("Exact ESP32 module selection");
    expect(readme).toContain("Antenna keepout");
    expect(readme).toMatch(/human electronics engineer must create/i);
  });
  it("bundle contains every scaffold file", () => {
    const files = exportKicadScaffoldFiles(project, mappings);
    const bundle = exportKicadScaffoldBundle(project, mappings);
    expect(files.map((f) => f.name)).toContain("README_KICAD_HANDOFF.md");
    for (const f of files) expect(bundle).toContain(`FILE: ${f.name}`);
  });
});

describe("experimental kicad schematic", () => {
  const exp = exportKicadExperimentalSchematic(project, mappings);
  it("is clearly marked experimental and warns against renaming", () => {
    expect(exp).toMatch(/EXPERIMENTAL/);
    expect(exp).toMatch(/may not open in KiCad/i);
    expect(exp).toContain("DO NOT rename to .kicad_sch");
  });
});

describe("eda validation + readiness", () => {
  it("flags TODO footprints and unverified ESP32", () => {
    const issues = runEdaValidation(project, mappings);
    const ids = issues.map((r) => r.id);
    expect(ids).toContain("eda_footprint_todo");
    expect(ids).toContain("eda_esp32_unverified");
  });
  it("computes readiness gates without blocking", () => {
    const r = computeEdaReadiness(project, mappings);
    expect(r.hasRequiredBlocks).toBe(true);
    expect(r.hasPinMap).toBe(true);
    expect(r.hasTestPoints).toBe(true);
    expect(typeof r.mappingCompleteness).toBe("number");
    expect(r.warnings.some((w) => /human review/i.test(w))).toBe(true);
  });
  it("mapping completeness rises when criticals are verified", () => {
    const base = mappingCompleteness(mappings);
    const verified = mappings.map((m) => ({ ...m, mappingConfidence: "verified" as const }));
    expect(mappingCompleteness(verified)).toBe(100);
    expect(mappingCompleteness(verified)).toBeGreaterThanOrEqual(base);
  });
});
