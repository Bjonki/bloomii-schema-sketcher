import type { Project } from "@/types/schema";
import type { ComponentLibraryEntry, ComponentMapping } from "@/lib/components";
import { entryById } from "@/lib/components";
import type {
  PcbBoardConfig,
  PcbConstraint,
  PcbConstraintSummary,
  PcbSide,
  PcbValidationIssue,
  PcbZone,
} from "./pcbTypes";
import { DEFAULT_PCB_BOARD, DEFAULT_PCB_CONSTRAINTS } from "./defaultPcbConstraints";

/**
 * PCB constraint engine — pure functions to build, reconcile, summarise,
 * validate and lay out board zones. Safe for tests + exports without the store.
 */

function bomRefsForBlocks(project: Project, blockIds: string[]): string[] {
  const refs: string[] = [];
  for (const id of blockIds) {
    const ref = project.bom.find((b) => b.blockId === id)?.reference;
    if (ref && !refs.includes(ref)) refs.push(ref);
  }
  return refs;
}

/** Build the default constraints, annotated with BOM references for their blocks. */
export function buildPcbConstraints(project: Project): PcbConstraint[] {
  return DEFAULT_PCB_CONSTRAINTS.map((c) => ({
    ...c,
    appliesToBlockIds: [...c.appliesToBlockIds],
    appliesToNets: [...c.appliesToNets],
    implementationGuidance: [...c.implementationGuidance],
    verificationMethod: [...c.verificationMethod],
    appliesToComponentIds: bomRefsForBlocks(project, c.appliesToBlockIds),
  }));
}

/** Reconcile stored constraints with defaults: keep status/notes edits by id. */
export function reconcilePcbConstraints(
  project: Project,
  existing: PcbConstraint[],
): PcbConstraint[] {
  const defaults = buildPcbConstraints(project);
  const byId = new Map(existing.map((c) => [c.id, c]));
  return defaults.map((def) => {
    const prev = byId.get(def.id);
    if (!prev) return def;
    return { ...def, status: prev.status, notes: prev.notes };
  });
}

function blockUnmapped(
  blockId: string,
  library: ComponentLibraryEntry[],
  mappings: ComponentMapping[],
): boolean {
  const m = mappings.find((x) => x.blockId === blockId);
  if (!m) return false;
  const hasSelection = !!m.selectedEntryId || !!m.manualOverride?.trim();
  if (hasSelection && entryById(library, m.selectedEntryId)) return false;
  return !hasSelection;
}

/** Count constraints that reference at least one unmapped component block. */
export function constraintsLinkedToUnmapped(
  constraints: PcbConstraint[],
  library: ComponentLibraryEntry[],
  mappings: ComponentMapping[],
): PcbConstraint[] {
  if (mappings.length === 0) return [];
  return constraints.filter((c) => c.appliesToBlockIds.some((b) => blockUnmapped(b, library, mappings)));
}

/** Summary counts for the page cards. */
export function summarizePcbConstraints(
  constraints: PcbConstraint[],
  library: ComponentLibraryEntry[] = [],
  mappings: ComponentMapping[] = [],
): PcbConstraintSummary {
  return {
    mustOpen: constraints.filter((c) => c.priority === "must" && c.status === "open").length,
    critical: constraints.filter((c) => c.severity === "critical").length,
    needsExpertReview: constraints.filter((c) => c.status === "needs_expert_review").length,
    linkedToUnmapped: constraintsLinkedToUnmapped(constraints, library, mappings).length,
    total: constraints.length,
    accepted: constraints.filter((c) => c.status === "accepted").length,
  };
}

/**
 * Completeness validation. Warns when key constraint families or the zone map
 * are missing. Never blocks anything.
 */
export function validatePcbConstraints(
  constraints: PcbConstraint[],
  board: PcbBoardConfig,
): PcbValidationIssue[] {
  const issues: PcbValidationIssue[] = [];
  const has = (predicate: (c: PcbConstraint) => boolean) => constraints.some((c) => c.status !== "rejected" && predicate(c));

  if (!has((c) => c.category === "rf_antenna")) {
    issues.push({ id: "no_antenna", severity: "critical", message: "No antenna/RF constraint.", recommendation: "Add an ESP32 antenna keepout constraint." });
  }
  if (!has((c) => c.category === "sensor_placement")) {
    issues.push({ id: "no_sensor_exposure", severity: "warning", message: "No sensor exposure/placement constraint.", recommendation: "Add sensor placement + airflow constraints." });
  }
  if (!has((c) => c.category === "analog" && c.appliesToBlockIds.some((b) => /soil/.test(b)))) {
    issues.push({ id: "no_soil_analog", severity: "warning", message: "No soil analog protection constraint.", recommendation: "Add a soil analog protection/routing constraint." });
  }
  if (!has((c) => c.category === "debug")) {
    issues.push({ id: "no_debug", severity: "warning", message: "No debug accessibility constraint.", recommendation: "Add a debug header accessibility constraint." });
  }
  if (!has((c) => c.category === "test_points")) {
    issues.push({ id: "no_test_points", severity: "warning", message: "No test-point constraint.", recommendation: "Add a test-point accessibility constraint." });
  }
  if (!has((c) => c.category === "mechanical" || c.category === "enclosure")) {
    issues.push({ id: "no_mechanical", severity: "warning", message: "No mechanical/enclosure notes.", recommendation: "Add mechanical/enclosure constraints." });
  }
  if (board.enclosureConcept === "unknown") {
    issues.push({ id: "no_zone_map", severity: "info", message: "Board zone map not configured.", recommendation: "Set the enclosure concept + port/exit/antenna sides for the zone map." });
  }
  return issues;
}

// ---------- zone map ----------

interface ZoneSpec {
  id: string;
  name: string;
  category: PcbZone["category"];
  side: PcbSide | "center";
  keepout?: boolean;
  note?: string;
}

/** Compute the conceptual board zones (normalised 0..100) from the board config. */
export function computeZones(board: PcbBoardConfig): PcbZone[] {
  const specs: ZoneSpec[] = [
    { id: "zone_power", name: "USB / Power", category: "power", side: board.usbPortSide, note: "USB-C at edge" },
    { id: "zone_mcu", name: "MCU / Antenna", category: "rf_antenna", side: board.antennaEdgeSide, keepout: true, note: "Antenna keepout" },
    { id: "zone_sensor", name: "Sensor Exposure", category: "sensor_placement", side: board.sensorExposureSide, note: "Airflow + optical window" },
    { id: "zone_soil", name: "Soil Probe / Analog", category: "analog", side: board.soilCableExitSide, note: "Filter near connector" },
    { id: "zone_debug", name: "Debug / Test", category: "debug", side: board.debugAccessSide, note: "Accessible header + test points" },
    { id: "zone_mech", name: "Mechanical / Mounting", category: "mechanical", side: "center", note: "Mounting holes + label area" },
  ];

  // Group by resolved side ("unknown" → center) and distribute within each band.
  const bySide = new Map<PcbSide | "center", ZoneSpec[]>();
  for (const s of specs) {
    const key = s.side === "unknown" ? "center" : s.side;
    const arr = bySide.get(key) ?? [];
    arr.push(s);
    bySide.set(key, arr);
  }

  const zones: PcbZone[] = [];
  for (const [side, group] of bySide) {
    const n = group.length;
    group.forEach((s, i) => {
      zones.push({ ...s, edge: s.side, ...slot(side, i, n) });
    });
  }
  return zones;
}

/** Compute a rectangle for zone i of n along a given board side. */
function slot(side: PcbSide | "center", i: number, n: number): { x: number; y: number; w: number; h: number } {
  const gap = 3;
  if (side === "top" || side === "bottom") {
    const band = 90;
    const w = (band - gap * (n - 1)) / n;
    const x = 5 + i * (w + gap);
    return { x, y: side === "top" ? 5 : 73, w, h: 22 };
  }
  if (side === "left" || side === "right") {
    const band = 90;
    const h = (band - gap * (n - 1)) / n;
    const y = 5 + i * (h + gap);
    return { x: side === "left" ? 5 : 71, y, w: 24, h };
  }
  // center: stack vertically in the middle
  const band = 60;
  const h = (band - gap * (n - 1)) / n;
  const y = 20 + i * (h + gap);
  return { x: 34, y, w: 32, h };
}

export { DEFAULT_PCB_BOARD, DEFAULT_PCB_CONSTRAINTS };
