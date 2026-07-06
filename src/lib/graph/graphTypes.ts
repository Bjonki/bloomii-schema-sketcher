import type { Tone } from "@/components/ui";

/**
 * Hardware Knowledge Graph — a typed, derived relationship layer.
 *
 * The graph is NOT the source of truth. It is deterministically rebuilt from the
 * existing HardwareDesign project + module data. It exists to answer dependency
 * questions ("what implements this requirement?", "what breaks if this block
 * changes?") and to surface relationship-driven health issues.
 */

export const GRAPH_DISCLAIMER =
  "Derived relationship layer for analysis only. The project JSON + module data remain the source of truth. Graph coverage reflects the links captured in the app — it does not claim to be complete.";

// ---------- node types ----------

export const NODE_TYPES = [
  "requirement",
  "block",
  "component",
  "net",
  "port",
  "pin",
  "power_rail",
  "connector",
  "firmware_module",
  "telemetry_field",
  "pcb_constraint",
  "mechanical_constraint",
  "sensor_quality_rule",
  "test_case",
  "qa_check",
  "fmea_item",
  "risk",
  "expert_feedback",
  "revision",
  "change",
  "electrical_assumption",
  "compliance_item",
  "pilot_artifact",
  "export_artifact",
  "decision",
  "unknown",
] as const;
export type NodeType = (typeof NODE_TYPES)[number];

// ---------- relationship types ----------

export const RELATIONSHIP_TYPES = [
  "implements",
  "verifies",
  "constrains",
  "depends_on",
  "produces",
  "consumes",
  "powers",
  "connects_to",
  "maps_to",
  "mitigates",
  "affected_by",
  "changed_by",
  "reviewed_by",
  "derived_from",
  "excludes",
  "documents",
  "blocks",
  "enables",
  "tests",
  "validates",
  "warns_about",
  "replaces",
  "supersedes",
  "belongs_to_revision",
  "requires",
  "optional_for",
  "conflicts_with",
] as const;
export type RelationshipType = (typeof RELATIONSHIP_TYPES)[number];

export const EDGE_CONFIDENCES = ["inferred_low", "inferred_medium", "explicit", "verified"] as const;
export type EdgeConfidence = (typeof EDGE_CONFIDENCES)[number];

export type EdgeDirectionality = "directed" | "bidirectional";

// ---------- entities ----------

export interface GraphNode {
  id: string;
  nodeType: NodeType;
  label: string;
  title: string;
  description: string;
  category: string;
  status: string;
  priority: string;
  severity: string;
  sourceModule: string;
  sourceId: string;
  tags: string[];
  metadata: Record<string, string | number | boolean>;
  createdAt: string;
  updatedAt: string;
}

export interface GraphEdge {
  id: string;
  sourceNodeId: string;
  targetNodeId: string;
  relationshipType: RelationshipType;
  confidence: EdgeConfidence;
  directionality: EdgeDirectionality;
  sourceModule: string;
  sourceField: string;
  rationale: string;
  metadata: Record<string, string | number | boolean>;
  createdAt: string;
  updatedAt: string;
}

export interface HardwareGraph {
  nodes: GraphNode[];
  edges: GraphEdge[];
  generatedAt: string;
  revision: string;
}

export interface GraphIndex {
  nodesById: Map<string, GraphNode>;
  edgesById: Map<string, GraphEdge>;
  outgoingEdgesByNodeId: Map<string, GraphEdge[]>;
  incomingEdgesByNodeId: Map<string, GraphEdge[]>;
  nodesByType: Map<NodeType, GraphNode[]>;
  nodesBySourceModule: Map<string, GraphNode[]>;
  edgesByRelationshipType: Map<RelationshipType, GraphEdge[]>;
}

export type HealthSeverity = "info" | "warning" | "error" | "critical";

export interface GraphHealthIssue {
  id: string;
  severity: HealthSeverity;
  title: string;
  description: string;
  nodeIds: string[];
  edgeIds: string[];
  recommendation: string;
  relatedModule: string;
  ruleId: string;
}

export interface GraphQueryResult {
  queryId: string;
  title: string;
  description: string;
  nodes: GraphNode[];
  edges: GraphEdge[];
  healthIssues: GraphHealthIssue[];
  summary: string;
}

// ---------- labels + tones ----------

export const NODE_TYPE_LABEL: Record<NodeType, string> = {
  requirement: "Requirement",
  block: "Hardware Block",
  component: "Component",
  net: "Net",
  port: "Port",
  pin: "Pin",
  power_rail: "Power Rail",
  connector: "Connector",
  firmware_module: "Firmware Module",
  telemetry_field: "Telemetry Field",
  pcb_constraint: "PCB Constraint",
  mechanical_constraint: "Mechanical Constraint",
  sensor_quality_rule: "Sensor Quality Rule",
  test_case: "Test Case",
  qa_check: "QA Check",
  fmea_item: "FMEA Item",
  risk: "Risk",
  expert_feedback: "Expert Feedback",
  revision: "Revision",
  change: "Change",
  electrical_assumption: "Electrical Assumption",
  compliance_item: "Compliance Item",
  pilot_artifact: "Pilot Artifact",
  export_artifact: "Export Artifact",
  decision: "Decision",
  unknown: "Unknown",
};

export const RELATIONSHIP_LABEL: Record<RelationshipType, string> = {
  implements: "implements",
  verifies: "verifies",
  constrains: "constrains",
  depends_on: "depends on",
  produces: "produces",
  consumes: "consumes",
  powers: "powers",
  connects_to: "connects to",
  maps_to: "maps to",
  mitigates: "mitigates",
  affected_by: "affected by",
  changed_by: "changed by",
  reviewed_by: "reviewed by",
  derived_from: "derived from",
  excludes: "excludes",
  documents: "documents",
  blocks: "blocks",
  enables: "enables",
  tests: "tests",
  validates: "validates",
  warns_about: "warns about",
  replaces: "replaces",
  supersedes: "supersedes",
  belongs_to_revision: "belongs to revision",
  requires: "requires",
  optional_for: "optional for",
  conflicts_with: "conflicts with",
};

export const HEALTH_SEVERITY_TONE: Record<HealthSeverity, Tone> = {
  info: "blue",
  warning: "amber",
  error: "orange",
  critical: "red",
};

export const CONFIDENCE_TONE: Record<EdgeConfidence, Tone> = {
  inferred_low: "slate",
  inferred_medium: "blue",
  explicit: "green",
  verified: "violet",
};

const NODE_TYPE_TONE_MAP: Partial<Record<NodeType, Tone>> = {
  requirement: "violet",
  block: "green",
  connector: "green",
  fmea_item: "orange",
  risk: "red",
  expert_feedback: "amber",
  compliance_item: "amber",
  test_case: "blue",
  qa_check: "blue",
};

export function nodeTypeTone(t: NodeType): Tone {
  return NODE_TYPE_TONE_MAP[t] ?? "slate";
}

/** Node types considered "artifacts that should trace to a requirement". */
export const REQUIREMENT_TRACEABLE_TYPES: NodeType[] = ["block", "component", "test_case", "fmea_item"];

/** Store section id each node type deep-links to. */
export const NODE_SECTION: Record<NodeType, string> = {
  requirement: "traceability",
  block: "blocks",
  component: "componentMapping",
  net: "connections",
  port: "pinMap",
  pin: "pinMap",
  power_rail: "electrical",
  connector: "blocks",
  firmware_module: "firmware",
  telemetry_field: "telemetryContract",
  pcb_constraint: "pcbConstraints",
  mechanical_constraint: "mechanical",
  sensor_quality_rule: "sensorQuality",
  test_case: "testPlan",
  qa_check: "pilotPack",
  fmea_item: "fmea",
  risk: "validation",
  expert_feedback: "expertReview",
  revision: "revisions",
  change: "revisions",
  electrical_assumption: "electrical",
  compliance_item: "compliance",
  pilot_artifact: "pilotPack",
  export_artifact: "export",
  decision: "decisions",
  unknown: "cockpit",
};
