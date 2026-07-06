import { describe, it, expect } from "vitest";
import { createDefaultBloomiiProject } from "@/data/defaultProject";
import { summarizeValidation, validateProject } from "@/lib/validation";
import type { Project } from "@/types/schema";

function clone(p: Project): Project {
  return JSON.parse(JSON.stringify(p)) as Project;
}

describe("validation engine", () => {
  it("default Bloomii project has no critical or error findings", () => {
    const counts = summarizeValidation(validateProject(createDefaultBloomiiProject()));
    expect(counts.critical).toBe(0);
    expect(counts.error).toBe(0);
  });

  it("missing 3.3V rail is critical", () => {
    const p = clone(createDefaultBloomiiProject());
    p.powerRails = [];
    p.nets = p.nets.map((n) => (/3\.?3/.test(n.voltage ?? "") ? { ...n, voltage: "" } : n));
    const found = validateProject(p).find((r) => r.id === "no_3v3");
    expect(found?.severity).toBe("critical");
  });

  it("missing common ground is critical", () => {
    const p = clone(createDefaultBloomiiProject());
    p.nets = p.nets.filter((n) => n.signalClass !== "ground");
    expect(validateProject(p).some((r) => r.id === "no_gnd" && r.severity === "critical")).toBe(true);
  });

  it("soil probe wired straight to the ADC is critical", () => {
    const p = clone(createDefaultBloomiiProject());
    p.nets.push({
      id: "bad_soil",
      name: "Soil direct",
      signalClass: "analog",
      sourceBlockId: "soil_connector",
      sourcePortId: "PROBE_SIG",
      targetBlockIds: ["esp32"],
      targetPortIds: ["ADC_SOIL"],
      riskFlags: [],
    });
    expect(validateProject(p).some((r) => r.id === "soil_direct" && r.severity === "critical")).toBe(true);
  });

  it("missing test points produce warnings", () => {
    const p = clone(createDefaultBloomiiProject());
    p.testPoints = [];
    const ids = validateProject(p).map((r) => r.id);
    expect(ids).toContain("no_tp_3v3");
    expect(ids).toContain("no_tp_soil");
  });

  it("a forbidden feature as a required block is critical", () => {
    const p = clone(createDefaultBloomiiProject());
    p.blocks[0].notes = "switches a mains relay";
    expect(validateProject(p).some((r) => r.severity === "critical" && r.id.startsWith("forbidden_"))).toBe(true);
  });

  it("removing the MCU is critical", () => {
    const p = clone(createDefaultBloomiiProject());
    p.blocks = p.blocks.filter((b) => b.category !== "mcu");
    expect(validateProject(p).some((r) => r.id === "mcu_missing" && r.severity === "critical")).toBe(true);
  });
});
