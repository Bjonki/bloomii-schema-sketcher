import type {
  GraphEdge,
  GraphHealthIssue,
  GraphIndex,
  GraphNode,
  GraphQueryResult,
  HardwareGraph,
  NodeType,
} from "./graphTypes";
import { incoming, nodesOfType, otherEnd, outgoing } from "./graphIndex";
import { getGraphHealthIssues, type GraphHealthContext } from "./graphValidation";

// ---------- neighborhood + dependency traversal ----------

export interface Subgraph {
  nodes: GraphNode[];
  edges: GraphEdge[];
}

export function getNodeNeighborhood(index: GraphIndex, nodeId: string, depth: number): Subgraph {
  const visited = new Set<string>();
  const edgeIds = new Set<string>();
  const edges: GraphEdge[] = [];
  let frontier = [nodeId];
  visited.add(nodeId);
  for (let d = 0; d < Math.max(1, depth); d++) {
    const next: string[] = [];
    for (const id of frontier) {
      for (const e of [...outgoing(index, id), ...incoming(index, id)]) {
        if (!edgeIds.has(e.id)) { edgeIds.add(e.id); edges.push(e); }
        const other = otherEnd(e, id);
        if (!visited.has(other)) { visited.add(other); next.push(other); }
      }
    }
    frontier = next;
  }
  const nodes = [...visited].map((id) => index.nodesById.get(id)).filter((n): n is GraphNode => !!n);
  return { nodes, edges };
}

export function getDependencies(index: GraphIndex, nodeId: string): GraphNode[] {
  return outgoing(index, nodeId).map((e) => index.nodesById.get(e.targetNodeId)).filter((n): n is GraphNode => !!n);
}

export function getDependents(index: GraphIndex, nodeId: string): GraphNode[] {
  return incoming(index, nodeId).map((e) => index.nodesById.get(e.sourceNodeId)).filter((n): n is GraphNode => !!n);
}

const byId = (index: GraphIndex, ids: string[]) => ids.map((id) => index.nodesById.get(id)).filter((n): n is GraphNode => !!n);

// ---------- targeted queries ----------

export function getRequirementsForArtifact(index: GraphIndex, nodeId: string): GraphNode[] {
  const ids = new Set<string>();
  for (const e of [...incoming(index, nodeId), ...outgoing(index, nodeId)]) {
    const other = otherEnd(e, nodeId);
    if (index.nodesById.get(other)?.nodeType === "requirement") ids.add(other);
  }
  return byId(index, [...ids]);
}

export function getTestsForRequirement(index: GraphIndex, requirementId: string): GraphNode[] {
  return incoming(index, requirementId).filter((e) => e.relationshipType === "verifies").map((e) => index.nodesById.get(e.sourceNodeId)).filter((n): n is GraphNode => !!n);
}

export function getRisksForArtifact(index: GraphIndex, nodeId: string): GraphNode[] {
  const ids = new Set<string>();
  for (const e of [...incoming(index, nodeId), ...outgoing(index, nodeId)]) {
    const other = otherEnd(e, nodeId);
    if (index.nodesById.get(other)?.nodeType === "risk") ids.add(other);
  }
  return byId(index, [...ids]);
}

export function getFmeaForRequirement(index: GraphIndex, requirementId: string): GraphNode[] {
  return incoming(index, requirementId).filter((e) => e.relationshipType === "affected_by" && index.nodesById.get(e.sourceNodeId)?.nodeType === "fmea_item").map((e) => index.nodesById.get(e.sourceNodeId)!).filter(Boolean);
}

export function getExpertFeedbackForRevision(index: GraphIndex, revisionId: string): GraphNode[] {
  return incoming(index, revisionId).filter((e) => e.relationshipType === "belongs_to_revision" && index.nodesById.get(e.sourceNodeId)?.nodeType === "expert_feedback").map((e) => index.nodesById.get(e.sourceNodeId)!).filter(Boolean);
}

const RESOLVED_FEEDBACK = new Set(["accepted", "implemented", "verified", "rejected", "deferred"]);

export function getUnresolvedBlockersForRevision(index: GraphIndex, revisionId: string): GraphNode[] {
  return getExpertFeedbackForRevision(index, revisionId).filter((f) => (f.severity === "critical" || f.severity === "major") && !RESOLVED_FEEDBACK.has(f.status));
}

export function getArtifactsAffectedByChange(index: GraphIndex, changeId: string): GraphNode[] {
  return getDependencies(index, changeId);
}

export function getOrphanNodes(index: GraphIndex): GraphNode[] {
  const skip: NodeType[] = ["export_artifact"];
  return [...index.nodesById.values()].filter((n) => !skip.includes(n.nodeType) && outgoing(index, n.id).length === 0 && incoming(index, n.id).length === 0);
}

const SYSTEM_TELEMETRY = ["device_id", "firmware_version", "timestamp", "uptime", "payload_version", "boot_count", "free_heap", "rssi_dbm"];

export function getTelemetryFieldsWithoutHardwareSource(index: GraphIndex): GraphNode[] {
  return nodesOfType(index, "telemetry_field").filter((t) => {
    if (SYSTEM_TELEMETRY.includes(t.sourceId.toLowerCase()) || t.metadata.future === true) return false;
    const mapped = outgoing(index, t.id).some((e) => e.relationshipType === "maps_to");
    const produced = incoming(index, t.id).some((e) => e.relationshipType === "produces");
    return !mapped && !produced;
  });
}

export function getFirmwareModulesWithoutHardwareSupport(index: GraphIndex): GraphNode[] {
  return nodesOfType(index, "firmware_module").filter((f) => !outgoing(index, f.id).some((e) => e.relationshipType === "depends_on"));
}

export function getTestsWithoutRequirements(index: GraphIndex): GraphNode[] {
  return nodesOfType(index, "test_case").filter((t) => {
    const verifiesReq = outgoing(index, t.id).some((e) => e.relationshipType === "verifies");
    const testsFmea = outgoing(index, t.id).some((e) => e.relationshipType === "tests");
    return !verifiesReq && !testsFmea;
  });
}

export function getRequirementsWithoutTests(index: GraphIndex): GraphNode[] {
  return nodesOfType(index, "requirement").filter((r) => !incoming(index, r.id).some((e) => e.relationshipType === "verifies"));
}

export function getComponentsWithoutRequirements(index: GraphIndex): GraphNode[] {
  return nodesOfType(index, "component").filter((c) => getRequirementsForArtifact(index, c.id).length === 0);
}

export function getBlocksWithoutRequirements(index: GraphIndex): GraphNode[] {
  return nodesOfType(index, "block").filter((b) => b.status !== "excluded" && !incoming(index, b.id).some((e) => e.relationshipType === "implements"));
}

const RESOLVED_MITIGATION = new Set(["implemented", "verified"]);

export function getCriticalFmeaWithoutMitigation(index: GraphIndex): GraphNode[] {
  return nodesOfType(index, "fmea_item").filter((f) => f.severity === "critical" && !RESOLVED_MITIGATION.has(f.status) && !incoming(index, f.id).some((e) => e.relationshipType === "mitigates"));
}

export type BlockerStage = "before_expert_review" | "before_pcb" | "before_bringup" | "before_pilot";

export function getUnresolvedExpertFeedbackBeforeStage(index: GraphIndex, stage: BlockerStage): GraphNode[] {
  const unresolved = nodesOfType(index, "expert_feedback").filter((f) => !RESOLVED_FEEDBACK.has(f.status));
  if (stage === "before_pcb" || stage === "before_expert_review") return unresolved.filter((f) => f.severity === "critical" || f.severity === "major");
  return unresolved;
}

export function getPilotQaChecksWithoutTestCoverage(index: GraphIndex): GraphNode[] {
  return nodesOfType(index, "qa_check").filter((q) => !outgoing(index, q.id).some((e) => e.relationshipType === "verifies"));
}

export function getExcludedFeatureViolations(index: GraphIndex, hardExclusions: string[]): GraphNode[] {
  const ex = hardExclusions.map((x) => x.toLowerCase()).filter(Boolean);
  return nodesOfType(index, "block").filter((b) => b.status === "required" && ex.some((kw) => `${b.sourceId} ${b.label}`.toLowerCase().includes(kw)));
}

export function getRevisionImpactSummary(index: GraphIndex, revisionId: string): Subgraph {
  const changes = incoming(index, revisionId).filter((e) => e.relationshipType === "belongs_to_revision" && index.nodesById.get(e.sourceNodeId)?.nodeType === "change").map((e) => e.sourceNodeId);
  const nodeIds = new Set<string>([revisionId, ...changes]);
  const edges: GraphEdge[] = [];
  for (const c of changes) for (const e of outgoing(index, c)) { edges.push(e); nodeIds.add(e.targetNodeId); }
  const nodes = [...nodeIds].map((id) => index.nodesById.get(id)).filter((n): n is GraphNode => !!n);
  return { nodes, edges };
}

export { getGraphHealthIssues };

// ---------- named query dispatcher (for the UI query panel) ----------

export const PREDEFINED_QUERIES: { id: string; title: string; description: string; needsFocus?: boolean }[] = [
  { id: "block_change_impact", title: "What breaks if this block changes?", description: "Everything that depends on the selected node.", needsFocus: true },
  { id: "requirements_without_tests", title: "Requirements without tests", description: "Requirements with no verifying test." },
  { id: "telemetry_without_source", title: "Telemetry without hardware source", description: "Telemetry fields with no mapped hardware/firmware source." },
  { id: "firmware_without_support", title: "Firmware without hardware support", description: "Firmware modules with no backing hardware block." },
  { id: "critical_fmea_without_mitigation", title: "Critical FMEA without mitigation", description: "Critical failure modes lacking a mitigation." },
  { id: "unresolved_feedback", title: "Unresolved expert feedback", description: "Critical/major expert feedback still open." },
  { id: "excluded_violations", title: "Excluded feature violations", description: "Excluded features present as required blocks." },
  { id: "orphan_blocks", title: "Orphan hardware blocks", description: "Blocks with no relationships." },
  { id: "pilot_qa_without_test", title: "Pilot QA without test coverage", description: "QA checks with no requirement/test link." },
  { id: "pcb_blockers", title: "PCB blockers", description: "Error/critical issues that block PCB prep." },
  { id: "prototype_blockers", title: "Prototype blockers", description: "Issues that block prototype-prep." },
  { id: "pilot_blockers", title: "Pilot blockers", description: "Issues that block pilot-prep." },
];

function result(queryId: string, title: string, description: string, nodes: GraphNode[], index: GraphIndex, healthIssues: GraphHealthIssue[] = []): GraphQueryResult {
  const nodeIds = new Set(nodes.map((n) => n.id));
  const edges: GraphEdge[] = [];
  for (const n of nodes) for (const e of outgoing(index, n.id)) if (nodeIds.has(e.targetNodeId)) edges.push(e);
  return { queryId, title, description, nodes, edges, healthIssues, summary: `${nodes.length} node(s), ${healthIssues.length} issue(s).` };
}

export function runNamedQuery(
  index: GraphIndex,
  graph: HardwareGraph,
  ctx: GraphHealthContext,
  queryId: string,
  focusNodeId?: string,
): GraphQueryResult {
  const meta = PREDEFINED_QUERIES.find((q) => q.id === queryId);
  const title = meta?.title ?? queryId;
  const desc = meta?.description ?? "";
  const issues = getGraphHealthIssues(index, graph, ctx);
  const byModule = (mods: string[], severities: string[]) => issues.filter((i) => mods.includes(i.relatedModule) && severities.includes(i.severity));

  switch (queryId) {
    case "block_change_impact": {
      if (!focusNodeId) return result(queryId, title, "Select a node first.", [], index);
      const sub = getNodeNeighborhood(index, focusNodeId, 2);
      return { queryId, title, description: desc, nodes: sub.nodes, edges: sub.edges, healthIssues: [], summary: `${sub.nodes.length} node(s) reachable within 2 hops of the selection.` };
    }
    case "requirements_without_tests": return result(queryId, title, desc, getRequirementsWithoutTests(index), index, byModule(["testing", "traceability"], ["warning", "error", "critical"]));
    case "telemetry_without_source": return result(queryId, title, desc, getTelemetryFieldsWithoutHardwareSource(index), index);
    case "firmware_without_support": return result(queryId, title, desc, getFirmwareModulesWithoutHardwareSupport(index), index);
    case "critical_fmea_without_mitigation": return result(queryId, title, desc, getCriticalFmeaWithoutMitigation(index), index);
    case "unresolved_feedback": return result(queryId, title, desc, getUnresolvedExpertFeedbackBeforeStage(index, "before_pcb"), index);
    case "excluded_violations": return result(queryId, title, desc, getExcludedFeatureViolations(index, ctx.hardExclusions), index);
    case "orphan_blocks": return result(queryId, title, desc, getOrphanNodes(index).filter((n) => n.nodeType === "block"), index);
    case "pilot_qa_without_test": return result(queryId, title, desc, getPilotQaChecksWithoutTestCoverage(index), index);
    case "pcb_blockers": {
      const rel = byModule(["pcb", "fmea", "electrical", "architecture", "expertReview"], ["error", "critical"]);
      return result(queryId, title, desc, byId(index, [...new Set(rel.flatMap((i) => i.nodeIds))]), index, rel);
    }
    case "prototype_blockers": {
      const rel = byModule(["firmware", "telemetry", "testing"], ["warning", "error", "critical"]);
      return result(queryId, title, desc, byId(index, [...new Set(rel.flatMap((i) => i.nodeIds))]), index, rel);
    }
    case "pilot_blockers": {
      const rel = byModule(["pilot", "compliance", "sensorQuality", "expertReview"], ["warning", "error", "critical"]);
      return result(queryId, title, desc, byId(index, [...new Set(rel.flatMap((i) => i.nodeIds))]), index, rel);
    }
    default: return result(queryId, title, desc, [], index);
  }
}
