import type { Project } from "@/types/schema";
import type {
  ComponentLibraryEntry,
  ComponentMapping,
  ComponentMappingConfidence,
} from "./componentTypes";
import { DEFAULT_COMPONENT_LIBRARY } from "./componentLibrary";

/**
 * Component mapping engine.
 *
 * Deterministically suggests candidate library entries for each design block and
 * builds editable per-block mappings. Pure functions only — safe for tests and
 * exports without the store.
 */

interface BlockMappingSpec {
  blockId: string;
  role: string;
  candidateEntryIds: string[];
  notes?: string;
}

/** Which library entries are candidates for each design block. */
const BLOCK_MAPPING_SPECS: BlockMappingSpec[] = [
  { blockId: "esp32", role: "MCU / connectivity", candidateEntryIds: ["esp32_wroom"] },
  { blockId: "usb_power", role: "Power input (USB-C)", candidateEntryIds: ["usbc_receptacle"] },
  { blockId: "usb_protection", role: "Input protection", candidateEntryIds: ["esd_protection"], notes: "Input protection (TVS/fuse/reverse) — confirm exact network with an engineer." },
  { blockId: "regulator", role: "3.3V logic rail", candidateEntryIds: ["reg_3v3"] },
  { blockId: "i2c_pullups", role: "I2C pull-ups", candidateEntryIds: [], notes: "Generic 2x 4.7k resistors to 3V3 — manual part." },
  { blockId: "temp_humidity", role: "Temperature / humidity", candidateEntryIds: ["sht3x", "aht20", "bme280"] },
  { blockId: "light_sensor", role: "Light / lux", candidateEntryIds: ["bh1750", "veml7700"] },
  { blockId: "soil_connector", role: "Soil probe + external connector", candidateEntryIds: ["soil_cap_probe", "soil_connector"], notes: "Probe and connector are distinct decisions — pick the primary and note the other." },
  { blockId: "soil_protection", role: "Soil analog protection / filter", candidateEntryIds: ["esd_protection"] },
  { blockId: "probe_power_switch", role: "Soil probe power switch (optional)", candidateEntryIds: [], notes: "Optional high-side load switch — manual part." },
  { blockId: "status_led", role: "User output (status)", candidateEntryIds: ["status_led"] },
  { blockId: "button", role: "User input (pair/reset)", candidateEntryIds: ["pair_button"] },
  { blockId: "debug_header", role: "Firmware bring-up header", candidateEntryIds: ["debug_header"] },
  { blockId: "test_points", role: "Manufacturing / bring-up test points", candidateEntryIds: ["test_points"] },
  { blockId: "battery_sense", role: "Battery sense (optional, DNP)", candidateEntryIds: [], notes: "Optional resistor divider to ADC1 — manual part, DNP by default." },
];

const SPEC_BY_BLOCK = new Map(BLOCK_MAPPING_SPECS.map((s) => [s.blockId, s]));

/** Fresh, editable copy of the default component library. */
export function buildComponentLibrary(): ComponentLibraryEntry[] {
  return DEFAULT_COMPONENT_LIBRARY.map((e) => ({
    ...e,
    packageOptions: [...e.packageOptions],
    keySpecs: [...e.keySpecs],
    kicadSymbolCandidates: [...e.kicadSymbolCandidates],
    kicadFootprintCandidates: [...e.kicadFootprintCandidates],
    skidlLibraryCandidates: [...e.skidlLibraryCandidates],
    skidlPartCandidates: [...e.skidlPartCandidates],
    pros: [...e.pros],
    cons: [...e.cons],
    validationTests: [...e.validationTests],
    environmentalConcerns: [...e.environmentalConcerns],
    firmwareImplications: [...e.firmwareImplications],
    layoutImplications: [...e.layoutImplications],
    bomImplications: [...e.bomImplications],
  }));
}

export function entryById(
  library: ComponentLibraryEntry[],
  id?: string,
): ComponentLibraryEntry | undefined {
  return id ? library.find((e) => e.id === id) : undefined;
}

/** Confidence for a mapping given its selected entry (if any). */
export function computeMappingConfidence(entry?: ComponentLibraryEntry): ComponentMappingConfidence {
  if (!entry) return "unmapped";
  if (entry.selectionStatus === "rejected") return "unmapped";
  if (entry.selectionStatus === "selected") {
    switch (entry.maturity) {
      case "commercial_candidate":
        return entry.exactPartRequiredBeforePcb ? "high" : "verified";
      case "pilot_candidate":
        return "medium";
      case "prototype_only":
        return "low";
      case "future_candidate":
        return "low";
    }
  }
  if (entry.selectionStatus === "shortlisted") return "low";
  return "low";
}

/** Build warnings for a single mapping from its selected entry + spec. */
function mappingWarnings(
  spec: BlockMappingSpec | undefined,
  selected: ComponentLibraryEntry | undefined,
  isOptionalBlock: boolean,
): string[] {
  const warnings: string[] = [];
  if (!selected) {
    if (spec && spec.candidateEntryIds.length === 0) {
      warnings.push("No library candidate — enter a manual part.");
    } else if (!isOptionalBlock) {
      warnings.push("No candidate selected yet.");
    }
    return warnings;
  }
  if (selected.exactPartRequiredBeforePcb) {
    warnings.push("Exact part must be confirmed before PCB.");
  }
  if (selected.maturity === "prototype_only") {
    warnings.push("Prototype-only part — not ready for a pilot pack.");
  }
  if (selected.environmentalConcerns.length > 0 && selected.validationTests.length === 0) {
    warnings.push("Environmental concern with no validation test linked.");
  }
  return warnings;
}

/** Build the default per-block mappings for a project. */
export function buildComponentMappings(
  project: Project,
  library: ComponentLibraryEntry[] = DEFAULT_COMPONENT_LIBRARY,
): ComponentMapping[] {
  const mappings: ComponentMapping[] = [];
  for (const block of project.blocks) {
    if (block.category === "note") continue;
    const spec = SPEC_BY_BLOCK.get(block.id);
    const role = spec?.role ?? block.name;
    const candidateEntryIds = spec?.candidateEntryIds ?? [];

    // Auto-select the single obvious candidate for low-risk, non-exact parts.
    let selectedEntryId: string | undefined;
    if (candidateEntryIds.length === 1) {
      const only = entryById(library, candidateEntryIds[0]);
      if (only && !only.exactPartRequiredBeforePcb && only.maturity === "commercial_candidate") {
        selectedEntryId = only.id;
      }
    }

    const selected = entryById(library, selectedEntryId);
    const isOptional = block.status === "optional" || block.status === "deferred";
    mappings.push({
      blockId: block.id,
      componentRole: role,
      selectedEntryId,
      candidateEntryIds,
      mappingConfidence: computeMappingConfidence(selected),
      notes: spec?.notes ?? "",
      warnings: mappingWarnings(spec, selected, isOptional),
      openQuestions: [],
    });
  }
  return mappings;
}

/**
 * Recompute the derived fields (confidence + warnings) of a mapping after a
 * user edits its selection. Keeps human-entered notes/openQuestions.
 */
export function refreshMapping(
  project: Project,
  library: ComponentLibraryEntry[],
  mapping: ComponentMapping,
): ComponentMapping {
  const block = project.blocks.find((b) => b.id === mapping.blockId);
  const spec = SPEC_BY_BLOCK.get(mapping.blockId);
  const selected = entryById(library, mapping.selectedEntryId);
  const isOptional = block?.status === "optional" || block?.status === "deferred";
  const warnings = mappingWarnings(spec, selected, isOptional);
  if (mapping.manualOverride && !selected) warnings.length = 0; // manual part clears "no candidate" noise
  return {
    ...mapping,
    mappingConfidence: selected ? computeMappingConfidence(selected) : mapping.manualOverride ? "low" : "unmapped",
    warnings,
  };
}

/**
 * Reconcile stored mappings with the current project: keep user edits by block,
 * add mappings for new blocks, drop mappings for removed blocks.
 */
export function reconcileComponentMappings(
  project: Project,
  library: ComponentLibraryEntry[],
  existing: ComponentMapping[],
): ComponentMapping[] {
  const defaults = buildComponentMappings(project, library);
  const byBlock = new Map(existing.map((m) => [m.blockId, m]));
  return defaults.map((def) => {
    const prev = byBlock.get(def.blockId);
    if (!prev) return def;
    return refreshMapping(project, library, { ...prev, candidateEntryIds: def.candidateEntryIds, componentRole: def.componentRole });
  });
}

/** The design blocks considered "critical" for PCB readiness. */
export const CRITICAL_COMPONENT_BLOCKS = [
  "esp32",
  "usb_power",
  "regulator",
  "temp_humidity",
  "soil_connector",
  "soil_protection",
] as const;

export function mappingForBlock(
  mappings: ComponentMapping[],
  blockId: string,
): ComponentMapping | undefined {
  return mappings.find((m) => m.blockId === blockId);
}
