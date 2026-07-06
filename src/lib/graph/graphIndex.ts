import type {
  GraphEdge,
  GraphIndex,
  GraphNode,
  HardwareGraph,
  NodeType,
  RelationshipType,
} from "./graphTypes";

/** Build fast lookup structures over a graph. Pure + deterministic. */
export function buildGraphIndex(graph: HardwareGraph): GraphIndex {
  const nodesById = new Map<string, GraphNode>();
  const edgesById = new Map<string, GraphEdge>();
  const outgoingEdgesByNodeId = new Map<string, GraphEdge[]>();
  const incomingEdgesByNodeId = new Map<string, GraphEdge[]>();
  const nodesByType = new Map<NodeType, GraphNode[]>();
  const nodesBySourceModule = new Map<string, GraphNode[]>();
  const edgesByRelationshipType = new Map<RelationshipType, GraphEdge[]>();

  for (const n of graph.nodes) {
    nodesById.set(n.id, n);
    (nodesByType.get(n.nodeType) ?? nodesByType.set(n.nodeType, []).get(n.nodeType)!).push(n);
    (nodesBySourceModule.get(n.sourceModule) ?? nodesBySourceModule.set(n.sourceModule, []).get(n.sourceModule)!).push(n);
  }

  for (const e of graph.edges) {
    edgesById.set(e.id, e);
    (outgoingEdgesByNodeId.get(e.sourceNodeId) ?? outgoingEdgesByNodeId.set(e.sourceNodeId, []).get(e.sourceNodeId)!).push(e);
    (incomingEdgesByNodeId.get(e.targetNodeId) ?? incomingEdgesByNodeId.set(e.targetNodeId, []).get(e.targetNodeId)!).push(e);
    (edgesByRelationshipType.get(e.relationshipType) ?? edgesByRelationshipType.set(e.relationshipType, []).get(e.relationshipType)!).push(e);
    // Bidirectional edges are also reachable from the target side.
    if (e.directionality === "bidirectional") {
      (outgoingEdgesByNodeId.get(e.targetNodeId) ?? outgoingEdgesByNodeId.set(e.targetNodeId, []).get(e.targetNodeId)!).push(e);
      (incomingEdgesByNodeId.get(e.sourceNodeId) ?? incomingEdgesByNodeId.set(e.sourceNodeId, []).get(e.sourceNodeId)!).push(e);
    }
  }

  return { nodesById, edgesById, outgoingEdgesByNodeId, incomingEdgesByNodeId, nodesByType, nodesBySourceModule, edgesByRelationshipType };
}

export function nodesOfType(index: GraphIndex, type: NodeType): GraphNode[] {
  return index.nodesByType.get(type) ?? [];
}

export function outgoing(index: GraphIndex, nodeId: string): GraphEdge[] {
  return index.outgoingEdgesByNodeId.get(nodeId) ?? [];
}

export function incoming(index: GraphIndex, nodeId: string): GraphEdge[] {
  return index.incomingEdgesByNodeId.get(nodeId) ?? [];
}

/** The other end of an edge relative to a node. */
export function otherEnd(edge: GraphEdge, nodeId: string): string {
  return edge.sourceNodeId === nodeId ? edge.targetNodeId : edge.sourceNodeId;
}

/** Total degree (in + out, counting bidirectional once) for connectedness ranking. */
export function degree(index: GraphIndex, nodeId: string): number {
  const out = outgoing(index, nodeId).length;
  const inc = incoming(index, nodeId).length;
  return out + inc;
}
