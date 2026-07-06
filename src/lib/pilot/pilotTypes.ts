/**
 * Pilot Manufacturing Pack Generator — data model.
 *
 * Generates a structured pilot manufacturing + assembly pack for the Bloomii
 * MVP once the design is ready for a tiny controlled batch (5 bench boards →
 * 5–10 greenhouse units → 10–20 pilot units).
 *
 * This is NOT a mass-production manufacturing system.
 */

export const PILOT_DISCLAIMER =
  "Pilot manufacturing pack — not a commercial mass-production pack. Requires qualified electronics, safety, compliance and manufacturing review before any boards are built.";

export type BatchPurpose =
  | "bench_bringup_5_units"
  | "greenhouse_test_5_to_10_units"
  | "closed_pilot_10_to_20_units";

export type RiskGateStatus = "go" | "caution" | "stop";
export type RiskGateCategory = "stop" | "caution";

export interface RiskGate {
  id: string;
  title: string;
  category: RiskGateCategory;
  status: RiskGateStatus;
  rationale: string;
  /** True when the status is auto-derived from other subsystems. */
  auto: boolean;
  notes: string;
}

export interface RequiredInput {
  id: string;
  label: string;
  provided: boolean;
}

export interface ManufacturingFile {
  id: string;
  label: string;
  provided: boolean;
  notes: string;
}

export interface BomPackItem {
  reference: string;
  quantity: number;
  manufacturerPartNumber: string;
  supplierPartNumber: string;
  description: string;
  packageType: string;
  selectedAlternative: string;
  doNotSubstitute: boolean;
  risk: string;
  notes: string;
}

export interface QaStep {
  id: string;
  label: string;
}

export interface SparePart {
  item: string;
  recommendation: string;
}

export interface SupportTopic {
  id: string;
  title: string;
  guidance: string;
}

export interface ReadinessCategoryScore {
  name: string;
  score: number; // 0..100
  note: string;
}

export interface PilotReadinessResult {
  categories: ReadinessCategoryScore[];
  total: number;
  label: string;
  canBenchRun: boolean;
  canPilot: boolean;
}

/** The complete pilot manufacturing pack. */
export interface PilotPack {
  id: string;
  projectId: string;
  revision: string;
  intendedBatchSize: number;
  batchPurpose: BatchPurpose;
  readinessStatus: string;
  requiredInputs: RequiredInput[];
  manufacturingFiles: ManufacturingFile[];
  bomPack: BomPackItem[];
  assemblyInstructions: string[];
  flashingInstructions: string[];
  qaProcedure: QaStep[];
  deviceRegistryPlan: string[];
  packagingContents: string[];
  pilotSupportPlan: SupportTopic[];
  sparePartsPlan: SparePart[];
  riskGates: RiskGate[];
  openIssues: string[];
  exportArtifacts: string[];
  notes: string;
}

export const BATCH_PURPOSE_LABEL: Record<BatchPurpose, string> = {
  bench_bringup_5_units: "Bench bring-up (5 units)",
  greenhouse_test_5_to_10_units: "Greenhouse test (5–10 units)",
  closed_pilot_10_to_20_units: "Closed pilot (10–20 units)",
};

export const BATCH_DEFAULT_SIZE: Record<BatchPurpose, number> = {
  bench_bringup_5_units: 5,
  greenhouse_test_5_to_10_units: 8,
  closed_pilot_10_to_20_units: 15,
};

export const GATE_STATUS_LABEL: Record<RiskGateStatus, string> = {
  go: "Go",
  caution: "Caution",
  stop: "Stop",
};
