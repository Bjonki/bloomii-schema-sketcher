import type { EngineeringCockpit } from "@/lib/cockpit";
import type { GraphHealthIssue, GraphIndex, GraphSummary, HardwareGraph } from "@/lib/graph";
import type { RuleResult, RuleSummary } from "@/lib/rules";
import type { StaleArtifact } from "@/lib/impact";

/**
 * Intelligence layer — the single derived model that unifies the Knowledge
 * Graph, Design Rule Engine, Impact Analysis (staleness) and the Execution
 * Cockpit readiness into one coherent state.
 *
 * It is read-only and rebuilt from project state. It never asserts compliance,
 * certification or manufacturing readiness.
 */

export const INTELLIGENCE_DISCLAIMER =
  "Unified engineering intelligence for planning only — derived from the captured project data. NOT manufacturing-ready, NOT certified, and NOT a substitute for qualified expert review.";

// ---------- shared severity + stage ----------

export const SHARED_SEVERITIES = ["info", "warning", "error", "critical"] as const;
export type SharedSeverity = (typeof SHARED_SEVERITIES)[number];

export const SHARED_STAGES = [
  "concept",
  "module_prototype",
  "expert_review",
  "pcb_prep",
  "pcb_bringup",
  "greenhouse_test",
  "pilot_prep",
  "future",
] as const;
export type SharedStage = (typeof SHARED_STAGES)[number];

export const SHARED_STAGE_LABEL: Record<SharedStage, string> = {
  concept: "Concept",
  module_prototype: "Module prototype",
  expert_review: "Expert review",
  pcb_prep: "PCB prep",
  pcb_bringup: "PCB bring-up",
  greenhouse_test: "Greenhouse test",
  pilot_prep: "Pilot prep",
  future: "Future",
};

// ---------- shared artifact reference ----------

export interface ArtifactRef {
  artifactType: string;
  artifactId: string;
  label: string;
  sourceModule: string;
  /** Store section id the artifact lives in. */
  path: string;
  revisionId: string;
}

// ---------- debug stats ----------

export interface IntelligenceStats {
  graphNodeCount: number;
  graphEdgeCount: number;
  ruleEvaluationCount: number;
  evaluationMs: number;
  staleCount: number;
  healthIssueCount: number;
  lastRebuild: string;
  warnings: string[];
}

// ---------- state ----------

export interface IntelligenceState {
  graph: HardwareGraph;
  index: GraphIndex;
  graphSummary: GraphSummary;
  graphHealthIssues: GraphHealthIssue[];
  ruleResults: RuleResult[];
  ruleSummary: RuleSummary;
  readiness: EngineeringCockpit;
  staleArtifacts: StaleArtifact[];
  topBlockers: ArtifactRef[];
  topRisks: ArtifactRef[];
  suggestedActions: string[];
  lastUpdatedAt: string;
  currentRevisionId: string;
  stats: IntelligenceStats;
}

// ---------- what-changed delta ----------

export interface IntelligenceDelta {
  changed: boolean;
  newBlockers: string[];
  resolvedBlockers: string[];
  newStale: string[];
  blockerCountDelta: number;
  staleCountDelta: number;
  previousUpdatedAt: string | null;
}
