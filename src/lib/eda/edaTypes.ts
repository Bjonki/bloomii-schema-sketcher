import type { Project } from "@/types/schema";
import { makeFilename } from "@/lib/export";

/**
 * KiCad / SKiDL Export Layer — shared types + honesty helpers.
 *
 * This layer produces ROBUST INTERMEDIATE EXPORTS (SKiDL drafts, KiCad handoff
 * scaffolds, netlists, mapping reports) rather than fragile direct KiCad
 * schematic generation. Nothing here is manufacturing-ready and nothing here is
 * electrically validated. A qualified electronics engineer must create and
 * verify the real KiCad schematic before any PCB is manufactured.
 */

/** Disclaimer stamped onto every EDA artifact. */
export const EDA_DISCLAIMER =
  "KiCad/SKiDL handoff draft — NOT manufacturing-ready and NOT electrically validated. " +
  "Symbols, footprints and connections are candidate placeholders for engineering review. " +
  "A qualified electronics engineer must create and verify the final KiCad schematic before PCB manufacture.";

/** Extra warning shown on experimental KiCad schematic output. */
export const EDA_EXPERIMENTAL_WARNING =
  "Experimental. May not open in KiCad. Use as an implementation scaffold only — do not treat as a valid .kicad_sch file.";

/** How confident we are that a component maps to a real, orderable part. */
export type EdaMappingConfidence =
  | "unmapped"
  | "low"
  | "medium"
  | "high"
  | "verified";

/** Ordered so we can compare confidence levels numerically. */
export const CONFIDENCE_ORDER: EdaMappingConfidence[] = [
  "unmapped",
  "low",
  "medium",
  "high",
  "verified",
];

export function confidenceRank(c: EdaMappingConfidence): number {
  return CONFIDENCE_ORDER.indexOf(c);
}

export function confidenceAtLeast(
  c: EdaMappingConfidence,
  min: EdaMappingConfidence,
): boolean {
  return confidenceRank(c) >= confidenceRank(min);
}

/** A candidate mapping from a design block/component to KiCad + SKiDL parts. */
export interface EdaComponentMapping {
  id: string;
  blockId: string;
  /** Optional BOM component id / reference this mapping is anchored to. */
  componentId?: string;
  role: string;
  genericName: string;
  candidatePart: string;
  kicadSymbol: string;
  kicadFootprint: string;
  skidlLibrary: string;
  skidlPartName: string;
  datasheetUrl?: string;
  supplier?: string;
  lifecycleStatus?: string;
  mappingConfidence: EdaMappingConfidence;
  exactPartRequired: boolean;
  notes?: string;
  warnings: string[];
}

/** A logical net expressed for EDA/netlist export. */
export interface EdaNet {
  name: string;
  signalClass: string;
  voltage?: string;
  connectedReferences: string[];
  connectedPins: string[];
  notes?: string;
  warnings: string[];
}

/** Boolean readiness gates for the EDA export flows. Never blocks export. */
export interface EdaExportReadiness {
  hasRequiredBlocks: boolean;
  hasMappedCriticalComponents: boolean;
  hasPinMap: boolean;
  hasPowerRails: boolean;
  hasTestPoints: boolean;
  hasNoCriticalValidationIssues: boolean;
  hasNoExcludedFeatures: boolean;
  skidlReady: boolean;
  kicadScaffoldReady: boolean;
  experimentalKicadReady: boolean;
  /** 0..100 share of mappings at medium confidence or above. */
  mappingCompleteness: number;
  warnings: string[];
}

/** The EDA export artifact types. */
export type EdaExportType =
  | "skidl_draft"
  | "kicad_scaffold"
  | "kicad_handoff_readme"
  | "netlist_csv"
  | "component_mapping_report"
  | "kicad_experimental_schematic";

/** A virtual file inside a KiCad handoff scaffold bundle. */
export interface EdaScaffoldFile {
  name: string;
  content: string;
  mimeType: string;
  /** True when the file is only an experimental placeholder. */
  experimental?: boolean;
}

// ---------- filename helpers (revision + date stamped) ----------

/** `bloomii_rev_<rev>` filename stem, sanitized. */
export function revStem(project: Project): string {
  return `bloomii_${(project.revision || "rev")
    .normalize("NFKD")
    .replace(/[^a-zA-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .toLowerCase()}`;
}

/** Build a revision + date stamped EDA filename. */
export function edaFilename(project: Project, base: string, ext: string): string {
  return makeFilename(project, base, ext);
}

/** Critical blocks whose mapping quality gates the KiCad/experimental exports. */
export const CRITICAL_EDA_BLOCKS = [
  "esp32",
  "usb_power",
  "regulator",
  "temp_humidity",
  "soil_connector",
  "soil_protection",
] as const;

/** True when a symbol string is a concrete `Lib:Part` (no TODO / no ambiguity). */
export function isConcreteSymbol(symbol: string): boolean {
  if (!symbol) return false;
  if (/todo/i.test(symbol)) return false;
  if (/\bor\b/i.test(symbol)) return false;
  return /^[A-Za-z0-9_]+:[A-Za-z0-9_.\-+]+$/.test(symbol.trim());
}

/** True when a footprint string is concrete (no TODO / no ambiguity). */
export function isConcreteFootprint(footprint: string): boolean {
  if (!footprint) return false;
  if (/todo/i.test(footprint)) return false;
  if (/\bor\b/i.test(footprint)) return false;
  return true;
}
