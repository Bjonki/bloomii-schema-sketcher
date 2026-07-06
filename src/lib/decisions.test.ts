import { describe, it, expect } from "vitest";
import { createDefaultBloomiiProject } from "@/data/defaultProject";
import { applyDecision } from "@/lib/decisions";
import { computeReadiness } from "@/lib/readiness";
import { ruleBasedCopilotProvider } from "@/lib/copilot";
import { validateProject } from "@/lib/validation";

const project = createDefaultBloomiiProject();

describe("default decisions", () => {
  it("includes the 12 Bloomii MVP decisions", () => {
    expect(project.decisions.length).toBe(12);
    const ids = project.decisions.map((d) => d.id);
    for (const id of ["power_model", "battery_charger", "mcu_choice", "connectivity", "soil_probe", "wireless_pods", "light_sensor", "temp_rh_placement", "soil_connector", "automation_outputs", "ph_ec_co2", "enclosure_ip"]) {
      expect(ids).toContain(id);
    }
  });
});

describe("applyDecision", () => {
  it("defers the battery charger and marks the decision decided", () => {
    const { project: next, message } = applyDecision(project, "battery_charger");
    expect(next.blocks.find((b) => b.id === "battery_sense")?.status).toBe("deferred");
    expect(next.decisions.find((d) => d.id === "battery_charger")?.status).toBe("decided");
    expect(message.length).toBeGreaterThan(0);
  });

  it("USB-first marks power blocks required", () => {
    const { project: next } = applyDecision(project, "power_model");
    for (const id of ["usb_power", "usb_protection", "regulator"]) {
      expect(next.blocks.find((b) => b.id === id)?.status).toBe("required");
    }
  });

  it("adds a certified-module note to the ESP32", () => {
    const { project: next } = applyDecision(project, "mcu_choice");
    expect(next.blocks.find((b) => b.id === "esp32")?.notes).toMatch(/certified/i);
  });

  it("keeps the light sensor optional", () => {
    const { project: next } = applyDecision(project, "light_sensor");
    const light = next.blocks.find((b) => b.id === "light_sensor");
    expect(light?.status).toBe("optional");
    expect(light?.priority).toBe("should");
  });

  it("does not mutate the input project", () => {
    const before = project.blocks.find((b) => b.id === "battery_sense")?.status;
    applyDecision(project, "battery_charger");
    expect(project.blocks.find((b) => b.id === "battery_sense")?.status).toBe(before);
  });
});

describe("readiness score", () => {
  it("has 9 categories, a 0..100 total and the review-not-manufacture label", () => {
    const r = computeReadiness(project);
    expect(r.categories.length).toBe(9);
    expect(r.total).toBeGreaterThanOrEqual(0);
    expect(r.total).toBeLessThanOrEqual(100);
    expect(r.label).toMatch(/not manufacture/i);
  });

  it("rewards decided decisions", () => {
    const before = computeReadiness(project).total;
    const { project: p1 } = applyDecision(project, "power_model");
    const { project: p2 } = applyDecision(p1, "mcu_choice");
    expect(computeReadiness(p2).total).toBeGreaterThanOrEqual(before);
  });
});

describe("copilot decision intents", () => {
  const run = (intent: Parameters<typeof ruleBasedCopilotProvider.generateResponse>[0]["intent"]) =>
    ruleBasedCopilotProvider.generateResponse({ intent, project, validation: validateProject(project) });

  it("answers what blocks Rev 0.1", async () => {
    const res = await run("decisions_blocking");
    expect(res.content).toContain("blocking PCB Rev 0.1");
  });
  it("answers what to defer", async () => {
    const res = await run("decisions_defer");
    expect(res.content).toContain("defer");
    expect(res.content).toContain("Wireless smart pods");
  });
  it("answers smallest tests", async () => {
    const res = await run("decisions_smallest_tests");
    expect(res.content).toContain("Smallest test");
  });
  it("answers what to ask an expert", async () => {
    const res = await run("decisions_expert");
    expect(res.content).toContain("ask an electronics expert");
  });
});
