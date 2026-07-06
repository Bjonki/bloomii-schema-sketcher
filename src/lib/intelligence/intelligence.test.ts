import { describe, expect, it } from "vitest";
import { buildDefaultCockpitInput } from "@/lib/cockpit";
import {
  clearIntelligenceCache,
  computeChangeSignature,
  computeIntelligenceState,
  diffIntelligence,
  exportIntelligenceSummaryMarkdown,
  getIntelligenceState,
  selectImpactSensitiveArtifacts,
} from "./index";

describe("intelligence engine", () => {
  it("computes a unified state from project data", () => {
    const s = computeIntelligenceState(buildDefaultCockpitInput());
    expect(s.graph.nodes.length).toBeGreaterThan(20);
    expect(s.ruleResults.length).toBeGreaterThan(20);
    expect(s.readiness.categories.length).toBeGreaterThan(0);
    expect(s.stats.graphNodeCount).toBe(s.graph.nodes.length);
    expect(s.stats.ruleEvaluationCount).toBe(s.ruleResults.length);
  });

  it("is deterministic for the same input (nodes/edges/rules)", () => {
    const a = computeIntelligenceState(buildDefaultCockpitInput());
    const b = computeIntelligenceState(buildDefaultCockpitInput());
    expect(a.graph.nodes.map((n) => n.id)).toEqual(b.graph.nodes.map((n) => n.id));
    expect(a.ruleResults.map((r) => `${r.ruleCode}:${r.status}`)).toEqual(b.ruleResults.map((r) => `${r.ruleCode}:${r.status}`));
  });

  it("memoises by change signature", () => {
    clearIntelligenceCache();
    const input = buildDefaultCockpitInput();
    const s1 = getIntelligenceState(input);
    const s2 = getIntelligenceState(input);
    expect(s1).toBe(s2); // same reference from cache
    const sig = computeChangeSignature(input, "expert_review", []);
    expect(typeof sig).toBe("string");
  });

  it("delta detects new blockers vs a null previous", () => {
    const next = computeIntelligenceState(buildDefaultCockpitInput());
    const d = diffIntelligence(null, next);
    expect(d.changed).toBe(true);
    expect(d.newBlockers.length).toBe(next.topBlockers.length);
  });
});

describe("intelligence selectors + export", () => {
  it("selects impact-sensitive artifacts", () => {
    const s = computeIntelligenceState(buildDefaultCockpitInput());
    const arts = selectImpactSensitiveArtifacts(s);
    expect(Array.isArray(arts)).toBe(true);
  });

  it("exports an intelligence summary with the not-manufacturing-ready disclaimer", () => {
    const s = computeIntelligenceState(buildDefaultCockpitInput());
    const md = exportIntelligenceSummaryMarkdown(s);
    expect(md).toContain("Hardware Intelligence Summary");
    expect(md).toContain("NOT manufacturing-ready");
    expect(md).toContain("Readiness by stage");
  });
});
