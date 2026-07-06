import type { Project } from "@/types/schema";
import { genId } from "@/data/ids";
import type {
  EnclosureConcept,
  EnclosureZone,
  MechanicalCategory,
  MechanicalConstraint,
  MechanicalRisk,
  MechanicalWarning,
  Side,
} from "./mechanicalTypes";

/**
 * Mechanical constraint engine — summaries, validation warnings, readiness,
 * and the enclosure zone-diagram layout. Pure + deterministic.
 */

// ---------- summary ----------

export interface MechanicalSummary {
  total: number;
  must: number;
  critical: number;
  open: number;
  needsReview: number;
  resolved: number;
  openMust: number;
}

export function summarizeMechanical(constraints: MechanicalConstraint[]): MechanicalSummary {
  return {
    total: constraints.length,
    must: constraints.filter((c) => c.priority === "must").length,
    critical: constraints.filter((c) => c.severity === "critical").length,
    open: constraints.filter((c) => c.status === "open").length,
    needsReview: constraints.filter((c) => c.status === "needs_id_review" || c.status === "needs_pcb_review" || c.status === "prototype_test_required").length,
    resolved: constraints.filter((c) => c.status === "resolved" || c.status === "accepted").length,
    openMust: constraints.filter((c) => c.priority === "must" && c.status === "open").length,
  };
}

export const PRIORITY_ORDER: Record<MechanicalConstraint["priority"], number> = { must: 0, should: 1, could: 2 };
const SEVERITY_ORDER: Record<MechanicalConstraint["severity"], number> = { critical: 0, warning: 1, info: 2 };

export function sortConstraints(constraints: MechanicalConstraint[]): MechanicalConstraint[] {
  return [...constraints].sort((a, b) => PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority] || SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]);
}

// ---------- validation ----------

function w(severity: MechanicalWarning["severity"], code: string, message: string, recommendation: string): MechanicalWarning {
  return { id: code, severity, code, message, recommendation };
}

function hasCategory(constraints: MechanicalConstraint[], category: MechanicalCategory): boolean {
  return constraints.some((c) => c.category === category);
}

export function validateMechanical(concept: EnclosureConcept, constraints: MechanicalConstraint[], project: Project): MechanicalWarning[] {
  const out: MechanicalWarning[] = [];

  if (!hasCategory(constraints, "temp_humidity_airflow")) out.push(w("critical", "no_airflow_plan", "No temp/RH airflow plan.", "Add a temp/RH airflow-zone constraint — a sealed pocket biases readings."));
  if (!hasCategory(constraints, "splash_protection") && !hasCategory(constraints, "condensation_path")) out.push(w("warning", "no_moisture_plan", "No condensation/splash protection plan.", "Add splash-protection and condensation-path constraints."));
  if (!hasCategory(constraints, "strain_relief")) out.push(w("warning", "no_strain_relief", "No soil cable strain-relief plan.", "Add a soil cable exit + strain-relief constraint."));
  if (!hasCategory(constraints, "antenna_clearance")) out.push(w("critical", "no_antenna_plan", "No antenna clearance plan.", "Add an antenna-clearance constraint — RF reliability is a headline risk."));
  if (!hasCategory(constraints, "usb_access")) out.push(w("warning", "no_usb_plan", "No USB access plan.", "Add a USB-C access + water-path constraint."));
  if (!hasCategory(constraints, "debug_access")) out.push(w("warning", "no_debug_plan", "No debug access plan.", "Add a debug-access-after-assembly constraint."));
  if (!hasCategory(constraints, "qr_label")) out.push(w("warning", "no_label_plan", "No label / device-ID plan.", "Add a QR/label-area constraint for device identity + registry."));

  const lightIncluded = project.blocks.some((b) => b.id === "light_sensor" && b.status !== "excluded");
  if (lightIncluded && !hasCategory(constraints, "light_window")) out.push(w("warning", "light_no_window", "Light sensor is included but there is no optical-exposure plan.", "Add a light-window constraint or defer the light sensor."));

  if (concept.ipTarget === "ip65_future" && (concept.conceptStage === "module_test_box" || concept.conceptStage === "3d_printed_prototype")) {
    out.push(w("warning", "ip_target_too_high", "IP65 target is claimed for an early prototype stage.", "Keep the prototype at 'practical splash-resistant' and treat IP65 as a future, tested goal — no IP claims without a real test."));
  }
  if (concept.ipTarget === "none") out.push(w("info", "ip_none", "No moisture-protection intent set.", "Set at least a 'practical splash-resistant' intent for greenhouse use."));

  return out;
}

// ---------- readiness ----------

export interface MechanicalReadiness {
  score: number;
  critical: number;
  warnings: number;
  openMust: number;
  label: string;
}

export function computeMechanicalReadiness(concept: EnclosureConcept, constraints: MechanicalConstraint[], project: Project): MechanicalReadiness {
  const warnings = validateMechanical(concept, constraints, project);
  const critical = warnings.filter((x) => x.severity === "critical").length;
  const warn = warnings.filter((x) => x.severity === "warning").length;
  const openMust = summarizeMechanical(constraints).openMust;
  const score = Math.max(0, Math.min(100, 100 - critical * 20 - warn * 6 - openMust * 4));
  const label = critical > 0
    ? `${critical} critical mechanical gap(s) — resolve before PCB/pilot.`
    : warn > 0
      ? `${warn} mechanical plan(s) still missing.`
      : "Core enclosure plans are in place (review estimate, not a mechanical sign-off).";
  return { score, critical, warnings: warn, openMust, label };
}

// ---------- zone diagram ----------

function edge(side: Side, wBox: number, hBox: number): { x: number; y: number } {
  const board = { x: 25, y: 20, w: 50, h: 60 };
  const cx = board.x + board.w / 2 - wBox / 2;
  const cy = board.y + board.h / 2 - hBox / 2;
  switch (side) {
    case "top":
    case "front":
      return { x: cx, y: board.y - hBox - 2 };
    case "bottom":
    case "back":
      return { x: cx, y: board.y + board.h + 2 };
    case "left":
      return { x: board.x - wBox - 2, y: cy };
    case "right":
      return { x: board.x + board.w + 2, y: cy };
    default:
      return { x: cx, y: cy };
  }
}

/** Build a simplified, normalised (0..100) enclosure zone layout for the SVG. */
export function computeEnclosureZones(concept: EnclosureConcept): EnclosureZone[] {
  const zones: EnclosureZone[] = [];
  zones.push({ id: "z_board", label: "PCB outline", x: 25, y: 20, w: 50, h: 60, tone: "board" });

  const usb = edge(concept.usbSide, 18, 9);
  zones.push({ id: "z_usb", label: `USB (${concept.usbSide})`, x: usb.x, y: usb.y, w: 18, h: 9, tone: "usb" });

  const soil = edge(concept.soilCableExitSide, 20, 9);
  zones.push({ id: "z_soil", label: `Soil cable (${concept.soilCableExitSide})`, x: soil.x, y: soil.y + (concept.soilCableExitSide === concept.usbSide ? 11 : 0), w: 20, h: 9, tone: "soil" });

  const ant = edge(concept.antennaSide, 22, 9);
  zones.push({ id: "z_antenna", label: `Antenna keepout (${concept.antennaSide})`, x: ant.x, y: ant.y, w: 22, h: 9, tone: "antenna" });

  const sensor = edge(concept.sensorExposureSide, 20, 10);
  zones.push({ id: "z_sensor", label: `Temp/RH airflow (${concept.sensorExposureSide})`, x: sensor.x, y: sensor.y, w: 20, h: 10, tone: "sensor" });
  zones.push({ id: "z_light", label: "Light window", x: sensor.x + 22, y: sensor.y, w: 14, h: 8, tone: "light" });

  const debug = edge(concept.debugAccessSide, 18, 8);
  zones.push({ id: "z_debug", label: `Debug (${concept.debugAccessSide})`, x: debug.x, y: debug.y, w: 18, h: 8, tone: "debug" });

  // Mounting holes at board corners.
  for (const [i, pos] of [[28, 23], [67, 23], [28, 74], [67, 74]].entries()) {
    zones.push({ id: `z_mount_${i}`, label: "", x: pos[0], y: pos[1], w: 3, h: 3, tone: "mount" });
  }

  // QR label + condensation caution inside the board.
  zones.push({ id: "z_label", label: "QR / label", x: 30, y: 62, w: 18, h: 8, tone: "label" });
  zones.push({ id: "z_condensation", label: "Condensation caution", x: 52, y: 62, w: 20, h: 8, tone: "caution", caution: true });

  return zones;
}

// ---------- factories ----------

export function newMechanicalConstraint(patch: Partial<MechanicalConstraint> = {}): MechanicalConstraint {
  return {
    id: genId("mech"),
    title: patch.title ?? "New mechanical constraint",
    category: patch.category ?? "assembly",
    priority: patch.priority ?? "should",
    severity: patch.severity ?? "info",
    relatedBlockIds: patch.relatedBlockIds ?? [],
    relatedComponentIds: patch.relatedComponentIds ?? [],
    relatedPcbConstraintIds: patch.relatedPcbConstraintIds ?? [],
    relatedFmeaItemIds: patch.relatedFmeaItemIds ?? [],
    relatedTestCaseIds: patch.relatedTestCaseIds ?? [],
    description: patch.description ?? "",
    rationale: patch.rationale ?? "",
    designGuidance: patch.designGuidance ?? [],
    verificationMethod: patch.verificationMethod ?? [],
    status: patch.status ?? "open",
    notes: patch.notes ?? "",
  };
}

export function newMechanicalRisk(patch: Partial<MechanicalRisk> = {}): MechanicalRisk {
  return {
    id: genId("mrisk"),
    title: patch.title ?? "New mechanical risk",
    description: patch.description ?? "",
    severity: patch.severity ?? "warning",
    relatedConstraintIds: patch.relatedConstraintIds ?? [],
    relatedFmeaItemIds: patch.relatedFmeaItemIds ?? [],
    mitigation: patch.mitigation ?? "",
    testMethod: patch.testMethod ?? "",
    status: patch.status ?? "open",
  };
}
