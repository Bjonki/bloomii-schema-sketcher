/**
 * Bloomii Hardware Execution Cockpit — readiness model.
 *
 * Aggregates every subsystem (architecture, validation, component mapping, EDA
 * export, PCB constraints, firmware, telemetry, testing, pilot pack) into a
 * single execution readiness view.
 *
 * IMPORTANT: there is deliberately NO "manufacturing ready" score. We only speak
 * in terms of EXPERT-REVIEW readiness, PROTOTYPE readiness and PILOT-PREP
 * readiness — nothing here says a design is ready to mass-produce.
 */

export type ReadinessCategoryId =
  | "architecture"
  | "validation"
  | "component_mapping"
  | "eda_export"
  | "pcb_constraints"
  | "firmware"
  | "telemetry"
  | "testing"
  | "pilot_pack"
  | "overall_review_readiness";

export type ReadinessStatus = "not_started" | "weak" | "developing" | "review_ready" | "blocked";

export interface CategoryReadiness {
  category: ReadinessCategoryId;
  label: string;
  score: number; // 0..100
  status: ReadinessStatus;
  blockers: string[];
  warnings: string[];
  nextActions: string[];
  /** Store section ids this category links to. */
  linkedSections: string[];
}

export interface NextAction {
  id: string;
  text: string;
  priority: "high" | "medium" | "low";
  category: ReadinessCategoryId;
}

export interface BlockingIssue {
  id: string;
  category: ReadinessCategoryId;
  message: string;
  recommendation: string;
}

export interface ConsistencyIssue {
  id: string;
  severity: "info" | "warning" | "error";
  area: string;
  message: string;
  recommendation: string;
}

export interface OverallReadiness {
  status: ReadinessStatus;
  /** e.g. "Bloomii Rev 0.1 is ready for expert review". */
  headline: string;
  /** Strict, execution-focused label. */
  label: string;
  score: number;
  /** Prototype + pilot framings alongside the expert-review headline. */
  prototypeStatus: ReadinessStatus;
  pilotStatus: ReadinessStatus;
}

export interface CockpitReadiness {
  categories: CategoryReadiness[];
  overall: OverallReadiness;
  topRisks: { id: string; title: string; severity: string }[];
  blockingDecisions: { id: string; title: string; status: string }[];
  blockingIssues: BlockingIssue[];
  nextActions: NextAction[];
  consistency: ConsistencyIssue[];
}

export interface ExecutionFile {
  name: string;
  content: string;
}

export interface ExecutionManifest {
  project: string;
  revision: string;
  generatedAt: string;
  includedArtifacts: string[];
  missingArtifacts: string[];
  criticalWarnings: string[];
  recommendedNextActions: string[];
}

export const STATUS_LABEL: Record<ReadinessStatus, string> = {
  not_started: "Not started",
  weak: "Weak",
  developing: "Developing",
  review_ready: "Review ready",
  blocked: "Blocked",
};

export const CATEGORY_LABEL: Record<ReadinessCategoryId, string> = {
  architecture: "Architecture",
  validation: "Validation",
  component_mapping: "Component Mapping",
  eda_export: "EDA Export",
  pcb_constraints: "PCB Layout Constraints",
  firmware: "Firmware Skeleton",
  telemetry: "Telemetry Contract",
  testing: "Prototype Test",
  pilot_pack: "Pilot Pack",
  overall_review_readiness: "Overall Review Readiness",
};

/** Map a 0..100 score + blocker set to a readiness status. */
export function statusFor(score: number, blockers: string[], started = true): ReadinessStatus {
  if (blockers.length > 0) return "blocked";
  if (!started) return "not_started";
  if (score >= 75) return "review_ready";
  if (score >= 45) return "developing";
  if (score >= 20) return "weak";
  return "not_started";
}
