import { describe, expect, it } from "vitest";
import { buildDefaultCockpitInput } from "@/lib/cockpit";
import {
  buildGraphIndex,
  buildHardwareKnowledgeGraph,
  computeGraphSummary,
  exportGraphEdgesCsv,
  exportGraphNodesCsv,
  getExcludedFeatureViolations,
  getGraphHealthIssues,
  getNodeNeighborhood,
  getRequirementsWithoutTests,
  nodesOfType,
  runNamedQuery,
} from "./index";

function buildGraph() {
  const input = buildDefaultCockpitInput();
  const graph = buildHardwareKnowledgeGraph(input);
  const index = buildGraphIndex(graph);
  return { input, graph, index };
}

describe("graph builder", () => {
  it("builds a deterministic graph with typed nodes and edges", () => {
    const a = buildHardwareKnowledgeGraph(buildDefaultCockpitInput());
    const b = buildHardwareKnowledgeGraph(buildDefaultCockpitInput());
    expect(a.nodes.length).toBeGreaterThan(20);
    expect(a.edges.length).toBeGreaterThan(20);
    expect(a.nodes.map((n) => n.id)).toEqual(b.nodes.map((n) => n.id));
    expect(a.edges.map((e) => e.id)).toEqual(b.edges.map((e) => e.id));
  });

  it("creates requirement, block and fmea nodes", () => {
    const { index } = buildGraph();
    expect(nodesOfType(index, "requirement").length).toBeGreaterThan(0);
    expect(nodesOfType(index, "block").length).toBeGreaterThan(0);
    expect(nodesOfType(index, "fmea_item").length).toBeGreaterThan(0);
  });

  it("has unique node and edge ids", () => {
    const { graph } = buildGraph();
    expect(new Set(graph.nodes.map((n) => n.id)).size).toBe(graph.nodes.length);
    expect(new Set(graph.edges.map((e) => e.id)).size).toBe(graph.edges.length);
  });
});

describe("graph index + neighborhood", () => {
  it("indexes nodes by type and supports neighborhood traversal", () => {
    const { index } = buildGraph();
    const req = nodesOfType(index, "requirement")[0];
    const sub = getNodeNeighborhood(index, req.id, 1);
    expect(sub.nodes.some((n) => n.id === req.id)).toBe(true);
  });
});

describe("graph queries + health", () => {
  it("runs health rules and returns issues array", () => {
    const { index, graph, input } = buildGraph();
    const issues = getGraphHealthIssues(index, graph, { hardExclusions: input.project.hardExclusions });
    expect(Array.isArray(issues)).toBe(true);
  });

  it("detects an excluded feature present as a required block", () => {
    const input = buildDefaultCockpitInput();
    input.project.hardExclusions = ["esp32"]; // force a contrived exclusion
    const graph = buildHardwareKnowledgeGraph(input);
    const index = buildGraphIndex(graph);
    const violations = getExcludedFeatureViolations(index, input.project.hardExclusions);
    expect(violations.length).toBeGreaterThan(0);
  });

  it("named query returns a structured result", () => {
    const { index, graph, input } = buildGraph();
    const res = runNamedQuery(index, graph, { hardExclusions: input.project.hardExclusions }, "requirements_without_tests");
    expect(res.queryId).toBe("requirements_without_tests");
    expect(Array.isArray(res.nodes)).toBe(true);
    expect(getRequirementsWithoutTests(index).length).toBe(res.nodes.length);
  });
});

describe("graph summary + exports", () => {
  it("computes a summary with node/edge counts", () => {
    const { index, graph, input } = buildGraph();
    const issues = getGraphHealthIssues(index, graph, { hardExclusions: input.project.hardExclusions });
    const s = computeGraphSummary(graph, index, issues);
    expect(s.totalNodes).toBe(graph.nodes.length);
    expect(s.totalEdges).toBe(graph.edges.length);
    expect(s.nodesByType.length).toBeGreaterThan(0);
  });

  it("nodes and edges CSV have header + one row per item", () => {
    const { graph } = buildGraph();
    expect(exportGraphNodesCsv(graph).split("\r\n")).toHaveLength(graph.nodes.length + 1);
    expect(exportGraphEdgesCsv(graph).split("\r\n")).toHaveLength(graph.edges.length + 1);
  });
});
