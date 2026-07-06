import { toCsv } from "@/lib/export/exportTypes";
import type {
  GraphHealthIssue,
  GraphIndex,
  HardwareGraph,
  NodeType,
  RelationshipType,
} from "./graphTypes";
import {
  GRAPH_DISCLAIMER,
  HEALTH_SEVERITY_TONE,
  NODE_TYPE_LABEL,
  RELATIONSHIP_LABEL,
} from "./graphTypes";
import { degree } from "./graphIndex";
import { getNodeNeighborhood, getOrphanNodes } from "./graphQueries";

export interface GraphSummary {
  totalNodes: number;
  totalEdges: number;
  nodesByType: { type: NodeType; count: number }[];
  edgesByRelationship: { relationship: RelationshipType; count: number }[];
  orphanCount: number;
  criticalIssues: number;
  topConnected: { id: string; label: string; type: NodeType; degree: number }[];
}

export function computeGraphSummary(graph: HardwareGraph, index: GraphIndex, healthIssues: GraphHealthIssue[]): GraphSummary {
  const nodesByType = [...index.nodesByType.entries()].map(([type, ns]) => ({ type, count: ns.length })).sort((a, b) => b.count - a.count);
  const edgesByRelationship = [...index.edgesByRelationshipType.entries()].map(([relationship, es]) => ({ relationship, count: es.length })).sort((a, b) => b.count - a.count);
  const topConnected = graph.nodes
    .map((n) => ({ id: n.id, label: n.label, type: n.nodeType, degree: degree(index, n.id) }))
    .sort((a, b) => b.degree - a.degree)
    .slice(0, 8);
  return {
    totalNodes: graph.nodes.length,
    totalEdges: graph.edges.length,
    nodesByType,
    edgesByRelationship,
    orphanCount: getOrphanNodes(index).length,
    criticalIssues: healthIssues.filter((i) => i.severity === "critical" || i.severity === "error").length,
    topConnected,
  };
}

export function exportGraphJson(graph: HardwareGraph): string {
  return JSON.stringify(graph, null, 2);
}

export function exportGraphNodesCsv(graph: HardwareGraph): string {
  const rows = graph.nodes.map((n) => [n.id, NODE_TYPE_LABEL[n.nodeType], n.label, n.title, n.category, n.status, n.priority, n.severity, n.sourceModule, n.sourceId]);
  return toCsv(["ID", "Type", "Label", "Title", "Category", "Status", "Priority", "Severity", "Source module", "Source id"], rows);
}

export function exportGraphEdgesCsv(graph: HardwareGraph): string {
  const rows = graph.edges.map((e) => [e.sourceNodeId, RELATIONSHIP_LABEL[e.relationshipType], e.targetNodeId, e.confidence, e.directionality, e.sourceModule, e.sourceField, e.rationale]);
  return toCsv(["Source", "Relationship", "Target", "Confidence", "Directionality", "Source module", "Source field", "Rationale"], rows);
}

export function exportGraphHealthReport(healthIssues: GraphHealthIssue[]): string {
  const L: string[] = ["# Bloomii Hardware Knowledge Graph — Health Report", "", `> ${GRAPH_DISCLAIMER}`, ""];
  const order = ["critical", "error", "warning", "info"] as const;
  L.push(`Total issues: ${healthIssues.length}.`, "");
  for (const sev of order) {
    const items = healthIssues.filter((i) => i.severity === sev);
    if (items.length === 0) continue;
    L.push(`## ${sev.toUpperCase()} (${items.length})`, "");
    for (const i of items) {
      L.push(`- **${i.title}** [${i.ruleId}] — ${i.description}`);
      L.push(`  - Recommendation: ${i.recommendation}`);
      if (i.nodeIds.length) L.push(`  - Nodes: ${i.nodeIds.join(", ")}`);
    }
    L.push("");
  }
  void HEALTH_SEVERITY_TONE;
  return L.join("\n");
}

export function exportOrphansAndGapsMarkdown(index: GraphIndex, healthIssues: GraphHealthIssue[]): string {
  const orphans = getOrphanNodes(index);
  const L: string[] = ["# Bloomii Knowledge Graph — Orphans & Gaps", "", `> ${GRAPH_DISCLAIMER}`, ""];
  L.push(`## Orphan nodes (${orphans.length})`, "");
  if (orphans.length === 0) L.push("- None.");
  else for (const n of orphans) L.push(`- ${NODE_TYPE_LABEL[n.nodeType]}: ${n.label} (${n.id})`);
  L.push("");
  const gapRules = ["req_no_impl", "req_no_test", "block_no_req", "comp_no_block", "tele_no_source", "fw_no_hw", "test_orphan", "qa_orphan"];
  const gaps = healthIssues.filter((i) => gapRules.includes(i.ruleId));
  L.push(`## Traceability gaps (${gaps.length})`, "");
  if (gaps.length === 0) L.push("- None.");
  else for (const i of gaps) L.push(`- [${i.severity}] ${i.title}: ${i.description}`);
  return L.join("\n");
}

export function exportNodeNeighborhoodMarkdown(index: GraphIndex, nodeId: string, depth: number): string {
  const node = index.nodesById.get(nodeId);
  if (!node) return "# Node not found";
  const sub = getNodeNeighborhood(index, nodeId, depth);
  const L: string[] = [`# Neighborhood — ${node.label} (${NODE_TYPE_LABEL[node.nodeType]})`, "", `> ${GRAPH_DISCLAIMER}`, ""];
  L.push(`**Node:** ${node.title}  `);
  L.push(`**Source:** ${node.sourceModule} / ${node.sourceId}  `);
  L.push(`**Depth:** ${depth} — ${sub.nodes.length} node(s), ${sub.edges.length} edge(s)`, "");
  L.push("## Relationships", "");
  for (const e of sub.edges) {
    const s = index.nodesById.get(e.sourceNodeId);
    const t = index.nodesById.get(e.targetNodeId);
    if (!s || !t) continue;
    L.push(`- ${s.label} **${RELATIONSHIP_LABEL[e.relationshipType]}** ${t.label} _(${e.confidence})_`);
  }
  L.push("", "## Nodes", "");
  for (const n of sub.nodes) L.push(`- ${NODE_TYPE_LABEL[n.nodeType]}: ${n.label}`);
  return L.join("\n");
}
