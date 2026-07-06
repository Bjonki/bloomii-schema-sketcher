import { describe, expect, it } from "vitest";
import { buildDefaultCockpitInput } from "@/lib/cockpit";
import { buildGraphIndex, buildHardwareKnowledgeGraph } from "@/lib/graph";
import {
  analyzeImpact,
  buildImpactContext,
  buildPredefinedScenarios,
  exportAffectedArtifactsCsv,
  exportImpactAnalysisMarkdown,
  newScenario,
} from "./index";

function setup() {
  const input = buildDefaultCockpitInput();
  const ctx = buildImpactContext(input, "expert_review");
  const scenarios = buildPredefinedScenarios(ctx.index);
  return { input, ctx, scenarios };
}

describe("impact scenarios", () => {
  it("builds the 10 predefined scenarios with resolved sources", () => {
    const { scenarios } = setup();
    expect(scenarios).toHaveLength(10);
    expect(scenarios.find((s) => s.id === "change_esp32")?.sourceNodeIds.length).toBeGreaterThan(0);
  });
});

describe("impact engine", () => {
  it("is deterministic for the same scenario", () => {
    const { ctx, scenarios } = setup();
    const s = scenarios.find((x) => x.id === "change_esp32")!;
    const a = analyzeImpact(s, ctx);
    const b = analyzeImpact(s, ctx);
    expect(a.affectedArtifacts.map((x) => x.nodeId)).toEqual(b.affectedArtifacts.map((x) => x.nodeId));
    expect(a.recommendation).toBe(b.recommendation);
  });

  it("recommends do_not_proceed for adding a battery charger (scope risk)", () => {
    const { ctx, scenarios } = setup();
    const s = scenarios.find((x) => x.id === "add_battery_charger")!;
    const r = analyzeImpact(s, ctx);
    expect(r.recommendation).toBe("do_not_proceed");
  });

  it("recommends do_not_proceed for removing the debug header (essential)", () => {
    const { ctx, scenarios } = setup();
    const s = scenarios.find((x) => x.id === "remove_debug_header")!;
    const r = analyzeImpact(s, ctx);
    expect(r.recommendation).toBe("do_not_proceed");
  });

  it("recommends needs_expert_review for changing the ESP32 module", () => {
    const { ctx, scenarios } = setup();
    const s = scenarios.find((x) => x.id === "change_esp32")!;
    const r = analyzeImpact(s, ctx);
    expect(r.recommendation).toBe("needs_expert_review");
  });

  it("recommends proceed_with_updates for a telemetry payload change", () => {
    const { ctx, scenarios } = setup();
    const s = scenarios.find((x) => x.id === "change_telemetry_field")!;
    const r = analyzeImpact(s, ctx);
    expect(r.recommendation).toBe("proceed_with_updates");
  });

  it("buckets affected artifacts by type and always suggests re-running rules", () => {
    const { ctx, scenarios } = setup();
    const s = scenarios.find((x) => x.id === "change_soil_adc_pin")!;
    const r = analyzeImpact(s, ctx);
    expect(r.requiredActions.some((a) => /design rules/i.test(a.title))).toBe(true);
    expect(r.affectedArtifacts.length).toBeGreaterThan(0);
  });
});

describe("impact exports + ad-hoc scenario", () => {
  it("exports markdown + CSV for a result", () => {
    const { ctx, scenarios } = setup();
    const s = scenarios[0];
    const r = analyzeImpact(s, ctx);
    expect(exportImpactAnalysisMarkdown(s, r)).toContain("Impact Analysis");
    const csv = exportAffectedArtifactsCsv(r).split("\r\n");
    expect(csv[0]).toContain("Artifact");
    expect(csv).toHaveLength(r.affectedArtifacts.length + 1);
  });

  it("supports an ad-hoc scenario from a chosen node", () => {
    const input = buildDefaultCockpitInput();
    const index = buildGraphIndex(buildHardwareKnowledgeGraph(input));
    const ctx = buildImpactContext(input, "pcb_prep");
    const block = index.nodesById.get([...index.nodesByType.get("block")!][0].id)!;
    const scn = newScenario({ scenarioType: "modify_artifact", sourceNodeIds: [block.id], title: "Modify block", targetStage: "pcb_prep" });
    const r = analyzeImpact(scn, ctx);
    expect(r.scenarioId).toBe(scn.id);
  });
});
