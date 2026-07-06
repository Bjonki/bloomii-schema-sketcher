import { describe, it, expect } from "vitest";
import { createDefaultBloomiiProject } from "@/data/defaultProject";
import { validateProject } from "@/lib/validation";
import {
  buildExpertReviewPrompt,
  buildPcbDesignerPrompt,
  gatherCopilotFindings,
  ruleBasedCopilotProvider,
  type CopilotIntent,
} from "@/lib/copilot";
import type { Project } from "@/types/schema";

function clone(p: Project): Project {
  return JSON.parse(JSON.stringify(p)) as Project;
}

const project = createDefaultBloomiiProject();
const validation = validateProject(project);
const run = (intent: CopilotIntent, p: Project = project) =>
  ruleBasedCopilotProvider.generateResponse({ intent, project: p, validation: validateProject(p) });

describe("rule-based copilot provider", () => {
  it("answers every prompt intent with content", async () => {
    const intents: CopilotIntent[] = [
      "critique", "missing_test_points", "scope_creep", "expert_prompt", "pcb_prompt",
      "rev_checklist", "top_risks", "simplify", "battery", "light_sensor",
      "soil_review", "pinmap_review", "greenhouse_reliability", "sprint_tasks", "readiness",
    ];
    for (const intent of intents) {
      const res = await run(intent);
      expect(res.content.length).toBeGreaterThan(20);
      expect(res.intent).toBe(intent);
    }
  });

  it("critique produces a checklist", async () => {
    const res = await run("critique");
    expect(res.content).toContain("Architecture critique");
    expect(res.content).toContain("ESP32");
  });

  it("scope creep is clean on the default project", async () => {
    const res = await run("scope_creep");
    expect(res.actions.length).toBe(0);
    expect(res.content.toLowerCase()).toContain("clean");
  });

  it("detects camera scope creep and classifies it as Defer", async () => {
    const p = clone(project);
    p.blocks[0].notes = "prototype camera module for plant photos";
    const res = await run("scope_creep", p);
    expect(res.content).toContain("Camera");
    expect(res.content).toContain("Defer");
  });

  it("flags a missing test point", async () => {
    const p = clone(project);
    p.testPoints = p.testPoints.filter((t) => !/3\.?3/.test(`${t.label} ${t.signal}`));
    const res = await run("missing_test_points", p);
    expect(res.content).toContain("TP_3V3");
    expect(res.actions.some((a) => a.actionType === "add_test_point")).toBe(true);
  });

  it("top risks returns the top items with mitigations", async () => {
    const res = await run("top_risks");
    expect(res.content).toContain("Top risks");
    expect(res.content).toContain("Suggested mitigation");
  });
});

describe("prompt generators", () => {
  it("expert-review prompt has context + questions + brutal-critique ask", () => {
    const text = buildExpertReviewPrompt(project, validation);
    expect(text).toContain("Subject:");
    expect(text).toContain("Explicitly excluded");
    expect(text).toContain("REMOVE or SIMPLIFY");
  });

  it("PCB designer prompt has the required sections", () => {
    const text = buildPcbDesignerPrompt(project);
    for (const s of ["REQUIRED SCHEMATIC BLOCKS", "POWER REQUIREMENTS", "ESP32 REQUIREMENTS", "SOIL PROBE INTERFACE", "EXCLUSIONS", "DELIVERABLES REQUESTED"]) {
      expect(text).toContain(s);
    }
  });
});

describe("findings gathering", () => {
  it("returns an array (clean default has no forced findings)", () => {
    expect(Array.isArray(gatherCopilotFindings(project, validation))).toBe(true);
  });

  it("surfaces a fixable finding when a test point is missing", () => {
    const p = clone(project);
    p.testPoints = p.testPoints.filter((t) => !/3\.?3/.test(`${t.label} ${t.signal}`));
    const findings = gatherCopilotFindings(p, validateProject(p));
    expect(findings.some((f) => f.actionType === "add_test_point")).toBe(true);
  });
});
