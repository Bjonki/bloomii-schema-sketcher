/**
 * Component Library Mapping — data model.
 *
 * A structured mapping + decision-support system that connects high-level
 * Bloomii hardware blocks to CANDIDATE electronic components, KiCad symbols,
 * footprints and SKiDL placeholders. This is NOT a live supplier/pricing tool
 * and nothing here is manufacturing-ready. Every mapping is a candidate for
 * engineering review before schematic capture, KiCad/SKiDL export or PCB.
 */

export const COMPONENT_DISCLAIMER =
  "Candidate component mapping for engineering review — not a live supplier/pricing tool, not manufacturing-ready. " +
  "Exact parts, packages and footprints must be confirmed by a qualified electronics engineer before PCB.";

/** How far along a candidate part is towards being production-usable. */
export type ComponentMaturity =
  | "prototype_only"
  | "pilot_candidate"
  | "commercial_candidate"
  | "future_candidate";

/** Selection state of a candidate part in the library. */
export type ComponentSelectionStatus =
  | "candidate"
  | "shortlisted"
  | "selected"
  | "rejected"
  | "unknown";

/** Confidence that a block is mapped to a real, orderable part. */
export type ComponentMappingConfidence =
  | "unmapped"
  | "low"
  | "medium"
  | "high"
  | "verified";

/** Broad component category used for grouping/filtering. */
export type ComponentLibraryCategory =
  | "mcu"
  | "power_input"
  | "regulator"
  | "temp_humidity"
  | "light"
  | "soil_probe"
  | "connector"
  | "protection"
  | "user_output"
  | "user_input"
  | "debug"
  | "test";

/** A candidate electronic component with engineering context. */
export interface ComponentLibraryEntry {
  id: string;
  category: ComponentLibraryCategory;
  role: string;
  displayName: string;
  genericDescription: string;
  candidatePartNumber: string;
  manufacturer: string;
  partFamily: string;
  packageOptions: string[];
  voltageRange: string;
  interfaceType: string;
  keySpecs: string[];
  kicadSymbolCandidates: string[];
  kicadFootprintCandidates: string[];
  skidlLibraryCandidates: string[];
  skidlPartCandidates: string[];
  datasheetUrl: string;
  supplierNotes: string;
  pros: string[];
  cons: string[];
  riskLevel: "low" | "medium" | "high" | "critical";
  maturity: ComponentMaturity;
  selectionStatus: ComponentSelectionStatus;
  selectionNotes: string;
  validationTests: string[];
  environmentalConcerns: string[];
  firmwareImplications: string[];
  layoutImplications: string[];
  bomImplications: string[];
  exactPartRequiredBeforePcb: boolean;
}

/** A per-block mapping to one or more candidate library entries. */
export interface ComponentMapping {
  blockId: string;
  componentRole: string;
  selectedEntryId?: string;
  candidateEntryIds: string[];
  /** Free-text manual part when the library has no suitable candidate. */
  manualOverride?: string;
  mappingConfidence: ComponentMappingConfidence;
  notes: string;
  warnings: string[];
  openQuestions: string[];
}

/** An issue produced by the selection rules engine. */
export interface ComponentIssue {
  id: string;
  severity: "info" | "warning" | "error" | "critical";
  blockId: string;
  role: string;
  message: string;
  recommendation: string;
  /** Which readiness stage this gates. */
  stage: "schematic" | "kicad" | "pcb" | "pilot" | "general";
}

/** Summary counts for the Component Mapping page cards. */
export interface ComponentMappingSummary {
  criticalComponentsSelected: number;
  criticalComponentsTotal: number;
  exactPartsMissing: number;
  footprintsMissing: number;
  highRiskMappings: number;
  prototypeOnlySelected: number;
  totalMappings: number;
  selectedMappings: number;
}

export const MATURITY_LABEL: Record<ComponentMaturity, string> = {
  prototype_only: "Prototype only",
  pilot_candidate: "Pilot candidate",
  commercial_candidate: "Commercial candidate",
  future_candidate: "Future candidate",
};

export const SELECTION_STATUS_LABEL: Record<ComponentSelectionStatus, string> = {
  candidate: "Candidate",
  shortlisted: "Shortlisted",
  selected: "Selected",
  rejected: "Rejected",
  unknown: "Unknown",
};

export const CONFIDENCE_LABEL: Record<ComponentMappingConfidence, string> = {
  unmapped: "Unmapped",
  low: "Low",
  medium: "Medium",
  high: "High",
  verified: "Verified",
};

/** True when a footprint candidate string is concrete (no TODO/placeholder). */
export function isConcreteFootprint(footprint: string): boolean {
  if (!footprint) return false;
  return !/todo|tbd|select|placeholder|varies/i.test(footprint);
}

/** True when a symbol candidate string is concrete (no TODO/placeholder). */
export function isConcreteSymbol(symbol: string): boolean {
  if (!symbol) return false;
  if (/todo|tbd|select|placeholder/i.test(symbol)) return false;
  return /^[A-Za-z0-9_]+:[A-Za-z0-9_.\-+]+$/.test(symbol.trim());
}
