import { describe, it, expect } from "vitest";
import { createDefaultBloomiiProject } from "@/data/defaultProject";
import {
  buildSvg,
  exportBomCsv,
  exportExpertPrompt,
  exportMarkdown,
  exportMermaid,
  exportNetlistCsv,
  exportPcbPrompt,
  exportPinMapCsv,
  exportProjectJson,
  exportSkidlDraft,
  exportTestPointCsv,
  importProjectJson,
  makeFilename,
  pinMapFlags,
  sanitizeFilename,
  csvEscape,
} from "@/lib/export";

const project = createDefaultBloomiiProject();
const firstLine = (csv: string) => csv.split(/\r?\n/)[0];

describe("markdown review pack", () => {
  it("contains the key 24-section headings + disclaimer", () => {
    const md = exportMarkdown(project);
    for (const heading of [
      "Bloomii MVP Hardware Review Pack",
      "1. Executive Summary",
      "5. MVP Scope",
      "6. Explicit Exclusions",
      "8. Power Architecture",
      "11. Soil Probe Architecture",
      "14. Connection / Net Table",
      "15. BOM Draft",
      "16. Firmware Pin Map",
      "17. Test Point List",
      "18. PCB Layout Constraints",
      "20. Validation Results",
      "21. Hardware Risk Register",
      "23. Revision 0.1 Readiness Checklist",
      "24. Recommended Next Steps",
    ]) {
      expect(md).toContain(heading);
    }
    expect(md).toContain("Not manufacturing-ready");
    expect(md).toContain("ADC1");
  });
});

describe("csv exports have the specified headers", () => {
  it("BOM", () => {
    expect(firstLine(exportBomCsv(project))).toBe("Reference,Block,Category,Candidate Part,Alternative Part,Required,Quantity,Risk,Notes");
  });
  it("Netlist", () => {
    expect(firstLine(exportNetlistCsv(project))).toBe("Net Name,Signal Class,Voltage,Protocol,Source Block,Source Port,Target Blocks,Target Ports,Risk Flags,Notes");
  });
  it("Pin map", () => {
    expect(firstLine(exportPinMapCsv(project))).toBe("MCU Pin,Function,Connected To,Required,Constraints,Notes");
  });
  it("Test points", () => {
    expect(firstLine(exportTestPointCsv(project))).toBe("Test Point,Signal,Connected Net,Location Block,Required,Reason");
  });
});

describe("pin map validation flags", () => {
  it("flags a soil pin placed on ADC2", () => {
    const p = createDefaultBloomiiProject();
    const soil = p.pinMap.find((x) => /soil/i.test(x.function))!;
    soil.mcuPin = "GPIO25";
    soil.constraints = "";
    expect(pinMapFlags(p, soil).some((f) => f.includes("ADC2"))).toBe(true);
  });
  it("clean on the default ADC1 soil pin", () => {
    const soil = project.pinMap.find((x) => /soil/i.test(x.function))!;
    expect(pinMapFlags(project, soil).length).toBe(0);
  });
});

describe("json round trip + guarded import", () => {
  it("survives export → import", () => {
    const result = importProjectJson(exportProjectJson(project));
    expect(result.ok).toBe(true);
    expect(result.project?.blocks.length).toBe(project.blocks.length);
  });
  it("rejects invalid JSON without a project", () => {
    expect(importProjectJson("not json").ok).toBe(false);
    expect(importProjectJson('{"nope":1}').ok).toBe(false);
  });
});

describe("svg + mermaid + skidl + prompts", () => {
  it("svg is a standalone document with a disclaimer", () => {
    const svg = buildSvg(project, "system");
    expect(svg).toContain("<svg");
    expect(svg).toContain("</svg>");
    expect(svg).toContain("Not manufacturing-ready");
  });
  it("mermaid is a flowchart with exclusions/risk comments", () => {
    const mm = exportMermaid(project);
    expect(mm).toContain("flowchart LR");
    expect(mm).toContain("ESP32 Module");
    expect(mm).toContain("Exclusions");
  });
  it("skidl draft is marked non-runnable with warnings", () => {
    const py = exportSkidlDraft(project);
    expect(py).toContain("SKiDL-style draft for engineering discussion");
    expect(py).toContain("ADC1");
    expect(py).toContain('Net("GND")');
  });
  it("expert prompt has requested output sections", () => {
    const t = exportExpertPrompt(project);
    expect(t).toContain("Expert Review Request");
    expect(t).toContain("Pilot-readiness");
  });
  it("pcb prompt has deliverables", () => {
    const t = exportPcbPrompt(project);
    expect(t).toContain("Deliverables");
    expect(t).toContain("PCB layout");
  });
});

describe("filename + csv helpers", () => {
  it("sanitizes and stamps filenames with the revision", () => {
    const f = makeFilename(project, "bloomii_hardware_architecture", "svg");
    expect(f).toMatch(/^bloomii_hardware_architecture_rev_.*\.svg$/);
    expect(sanitizeFilename("Rev 0.1 (sketch)!")).toBe("rev_0_1_sketch");
  });
  it("escapes csv values with commas/quotes", () => {
    expect(csvEscape("a,b")).toBe('"a,b"');
    expect(csvEscape('he said "hi"')).toBe('"he said ""hi"""');
    expect(csvEscape("plain")).toBe("plain");
  });
});
