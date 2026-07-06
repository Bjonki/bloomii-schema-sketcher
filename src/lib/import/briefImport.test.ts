import { describe, it, expect } from "vitest";
import { parseBrief, RuleBasedBriefParserProvider, MockLLMBriefParserProvider, parsedBriefToJson } from "@/lib/import/briefParser";
import { mergeBriefIntoProject, replaceProjectFromBrief } from "@/lib/import/briefToProject";
import { createDefaultBloomiiProject } from "@/data/defaultProject";

const BLOOMII_BRIEF = `Bloomii for Greenhouses — main device.
USB-first: powered from USB-C with a 3.3V regulator. Battery is optional and deferred (no charger).
Compute is an ESP32 module with Wi-Fi to the cloud and optional BLE setup. Greenhouse Wi-Fi can be weak, so log RSSI.
Sensors: temperature and humidity (SHT4x over I2C), one wired capacitive soil moisture probe, and an optional light sensor (lux).
Include a status LED, a pair/reset button, a debug header and test points.
The device lives in a humid greenhouse with condensation, splashes, dust and direct sunlight.
No camera. No pH or EC. No CO2. No automation, valves, fans or relays. No mains voltage. No wireless pods and no gateway.`;

function blockIds(parsed: ReturnType<typeof parseBrief>): string[] {
  return parsed.blocks.map((b) => b.id);
}

describe("briefParser — Bloomii brief", () => {
  const parsed = parseBrief(BLOOMII_BRIEF);

  it("parses the Bloomii hardware brief into structured output", () => {
    expect(parsed.blocks.length).toBeGreaterThan(4);
    expect(blockIds(parsed)).toEqual(expect.arrayContaining(["esp32", "temp_humidity", "soil_connector", "usb_power"]));
    expect(parsed.assumptions.length).toBeGreaterThan(0);
    expect(parsed.summary.requiredBlocks.length).toBeGreaterThan(0);
    expect(parsedBriefToJson(parsed)).toContain("\"blocks\"");
  });

  it("detects exclusions with negation language", () => {
    const keys = parsed.exclusions.map((e) => e.key);
    expect(keys).toEqual(expect.arrayContaining(["camera", "ph", "ec", "co2", "automation", "mains", "wireless_pods", "gateway"]));
    // excluded items must NOT become blocks
    expect(blockIds(parsed)).not.toContain("camera");
  });

  it("detects USB-first and marks USB-C / protection / regulator required", () => {
    const usb = parsed.blocks.find((b) => b.id === "usb_power");
    const prot = parsed.blocks.find((b) => b.id === "usb_protection");
    const reg = parsed.blocks.find((b) => b.id === "regulator");
    expect(usb?.status).toBe("required");
    expect(prot?.status).toBe("required");
    expect(reg?.status).toBe("required");
    expect(parsed.assumptions.join(" ")).toMatch(/USB-first/i);
  });

  it("detects ESP32 and Wi-Fi (antenna keepout risk + connectivity decision)", () => {
    expect(blockIds(parsed)).toContain("esp32");
    expect(parsed.risks.some((r) => /antenna/i.test(r.title))).toBe(true);
    expect(parsed.decisions.some((d) => d.id === "dec_connectivity")).toBe(true);
  });

  it("detects the soil probe and the analog protection need", () => {
    expect(blockIds(parsed)).toEqual(expect.arrayContaining(["soil_connector", "soil_protection"]));
    const protection = parsed.blocks.find((b) => b.id === "soil_protection");
    expect(protection?.status).toBe("required");
  });

  it("keeps battery optional/deferred with no charger", () => {
    const bat = parsed.blocks.find((b) => b.id === "battery_sense");
    expect(bat).toBeTruthy();
    expect(["optional", "deferred"]).toContain(bat!.status);
    expect(blockIds(parsed)).not.toContain("battery_charger");
  });
});

describe("briefParser — scope creep", () => {
  it("flags automation as out-of-scope when it is not excluded", () => {
    const parsed = parseBrief("An ESP32 greenhouse monitor with automation and relays to control fans.");
    const warnings = parsed.warnings.join(" ").toLowerCase();
    expect(warnings).toContain("automation");
    expect(warnings).toMatch(/exclud|defer/);
    expect(parsed.decisions.some((d) => d.id === "dec_automation")).toBe(true);
  });

  it("flags pH/EC/CO₂/camera as scope creep when mentioned without exclusion", () => {
    const parsed = parseBrief("ESP32 device with a pH sensor and a camera for the greenhouse.");
    const warnings = parsed.warnings.join(" ").toLowerCase();
    expect(warnings).toMatch(/scope creep/);
  });
});

describe("briefToProject — merge", () => {
  it("does not duplicate equivalent blocks on merge", () => {
    const project = createDefaultBloomiiProject();
    const parsed = parseBrief("ESP32 module with Wi-Fi and a temperature and humidity sensor.");
    const { project: merged, diff } = mergeBriefIntoProject(project, parsed);
    expect(merged.blocks.filter((b) => b.id === "esp32")).toHaveLength(1);
    expect(merged.blocks.filter((b) => b.id === "temp_humidity")).toHaveLength(1);
    expect(diff.addedBlocks).not.toContain("ESP32 Module");
  });

  it("adds genuinely new content and preserves existing block status", () => {
    const project = createDefaultBloomiiProject();
    const before = project.blocks.find((b) => b.id === "esp32")!.status;
    const parsed = parseBrief("ESP32 with Wi-Fi to the cloud.");
    const { project: merged, diff } = mergeBriefIntoProject(project, parsed);
    expect(merged.blocks.find((b) => b.id === "esp32")!.status).toBe(before);
    expect(diff.addedRisks).toContain("Antenna keepout in enclosure");
  });
});

describe("briefToProject — replace", () => {
  it("builds a fresh schema-valid project from the brief", () => {
    const parsed = parseBrief(BLOOMII_BRIEF);
    const project = replaceProjectFromBrief(parsed);
    expect(project.blocks.length).toBe(parsed.blocks.length);
    expect(project.nets).toEqual([]);
    expect(project.hardExclusions.length).toBeGreaterThan(0);
    // every block must have the required schema fields
    for (const b of project.blocks) {
      expect(typeof b.x).toBe("number");
      expect(Array.isArray(b.ports)).toBe(true);
    }
  });
});

describe("briefParser — providers", () => {
  it("exposes a provider interface with rule-based and mock LLM implementations", () => {
    expect(RuleBasedBriefParserProvider.name).toMatch(/rule/i);
    const ruleParsed = RuleBasedBriefParserProvider.parse(BLOOMII_BRIEF);
    const llmParsed = MockLLMBriefParserProvider.parse(BLOOMII_BRIEF);
    // mock LLM reuses deterministic detections
    expect(llmParsed.blocks.map((b) => b.id)).toEqual(ruleParsed.blocks.map((b) => b.id));
    expect(llmParsed.assumptions.join(" ")).toMatch(/mock llm/i);
  });
});
