import type { Tone } from "@/components/ui";

/**
 * Enclosure + Mechanical Co-Design — data model.
 *
 * Captures mechanical/enclosure requirements that affect PCB layout, sensor
 * accuracy, Wi-Fi, moisture protection, cable strain relief, user handling,
 * assembly, pilot serviceability and manufacturing readiness.
 *
 * This is NOT a CAD tool and makes NO certified IP-rating claims — it produces
 * requirements + a handoff for an industrial/mechanical designer and PCB layout.
 */

export const MECHANICAL_DISCLAIMER =
  "Mechanical requirements + handoff generator — NOT a CAD tool and NOT a certified IP-rating. IP targets are design intents to be validated, not guarantees. A mechanical/industrial designer and PCB layout review are required before manufacture.";

// ---------- enums ----------

export const CONCEPT_STAGES = [
  "unknown",
  "module_test_box",
  "3d_printed_prototype",
  "pilot_enclosure",
  "commercial_concept",
] as const;
export type ConceptStage = (typeof CONCEPT_STAGES)[number];

export const MOUNTING_STYLES = [
  "hanging",
  "shelf",
  "wall_or_frame_mounted",
  "clipped_to_greenhouse",
  "stake_mounted",
  "unknown",
] as const;
export type MountingStyle = (typeof MOUNTING_STYLES)[number];

export const IP_TARGETS = [
  "none",
  "practical_splash_resistant",
  "ip54_candidate",
  "ip65_future",
  "unknown",
] as const;
export type IpTarget = (typeof IP_TARGETS)[number];

export const SIDES = ["top", "bottom", "left", "right", "front", "back", "unknown"] as const;
export type Side = (typeof SIDES)[number];

export const MECHANICAL_CATEGORIES = [
  "board_outline",
  "mounting",
  "usb_access",
  "soil_cable_exit",
  "antenna_clearance",
  "temp_humidity_airflow",
  "light_window",
  "button_access",
  "led_visibility",
  "debug_access",
  "qr_label",
  "strain_relief",
  "splash_protection",
  "condensation_path",
  "assembly",
  "serviceability",
  "seasonal_storage",
  "material_uv",
] as const;
export type MechanicalCategory = (typeof MECHANICAL_CATEGORIES)[number];

export type MechanicalPriority = "must" | "should" | "could";
export type MechanicalSeverity = "info" | "warning" | "critical";

export const MECHANICAL_STATUSES = [
  "open",
  "accepted",
  "needs_id_review",
  "needs_pcb_review",
  "prototype_test_required",
  "resolved",
] as const;
export type MechanicalStatus = (typeof MECHANICAL_STATUSES)[number];

export const MECH_RISK_STATUSES = ["open", "planned", "mitigated", "accepted", "resolved"] as const;
export type MechRiskStatus = (typeof MECH_RISK_STATUSES)[number];

// ---------- entities ----------

export interface EnclosureDimensions {
  widthMm: number;
  heightMm: number;
  depthMm: number;
}

export interface EnclosureConcept {
  id: string;
  name: string;
  conceptStage: ConceptStage;
  mountingStyle: MountingStyle;
  materialAssumption: string;
  ipTarget: IpTarget;
  dimensions: EnclosureDimensions;
  boardMounting: string;
  usbSide: Side;
  soilCableExitSide: Side;
  antennaSide: Side;
  sensorExposureSide: Side;
  debugAccessSide: Side;
  debugAccessPlan: string;
  labelLocation: string;
  serviceabilityNotes: string;
  notes: string;
}

export interface MechanicalConstraint {
  id: string;
  title: string;
  category: MechanicalCategory;
  priority: MechanicalPriority;
  severity: MechanicalSeverity;
  relatedBlockIds: string[];
  relatedComponentIds: string[];
  relatedPcbConstraintIds: string[];
  relatedFmeaItemIds: string[];
  relatedTestCaseIds: string[];
  description: string;
  rationale: string;
  designGuidance: string[];
  verificationMethod: string[];
  status: MechanicalStatus;
  notes: string;
}

export interface MechanicalRisk {
  id: string;
  title: string;
  description: string;
  severity: MechanicalSeverity;
  relatedConstraintIds: string[];
  relatedFmeaItemIds: string[];
  mitigation: string;
  testMethod: string;
  status: MechRiskStatus;
}

// ---------- warnings ----------

export interface MechanicalWarning {
  id: string;
  severity: MechanicalSeverity;
  code: string;
  message: string;
  recommendation: string;
}

// ---------- zone diagram ----------

export interface EnclosureZone {
  id: string;
  label: string;
  x: number;
  y: number;
  w: number;
  h: number;
  tone: "board" | "usb" | "soil" | "antenna" | "sensor" | "light" | "debug" | "label" | "mount" | "caution";
  caution?: boolean;
}

// ---------- label maps ----------

export const CONCEPT_STAGE_LABEL: Record<ConceptStage, string> = {
  unknown: "Unknown",
  module_test_box: "Module test box",
  "3d_printed_prototype": "3D-printed prototype",
  pilot_enclosure: "Pilot enclosure",
  commercial_concept: "Commercial concept",
};

export const MOUNTING_STYLE_LABEL: Record<MountingStyle, string> = {
  hanging: "Hanging",
  shelf: "Shelf / bench",
  wall_or_frame_mounted: "Wall / frame mounted",
  clipped_to_greenhouse: "Clipped to greenhouse",
  stake_mounted: "Stake mounted",
  unknown: "Unknown",
};

export const IP_TARGET_LABEL: Record<IpTarget, string> = {
  none: "None",
  practical_splash_resistant: "Practical splash-resistant",
  ip54_candidate: "IP54 candidate (intent)",
  ip65_future: "IP65 (future intent)",
  unknown: "Unknown",
};

export const SIDE_LABEL: Record<Side, string> = {
  top: "Top",
  bottom: "Bottom",
  left: "Left",
  right: "Right",
  front: "Front",
  back: "Back",
  unknown: "Unknown",
};

export const MECHANICAL_CATEGORY_LABEL: Record<MechanicalCategory, string> = {
  board_outline: "Board outline",
  mounting: "Mounting",
  usb_access: "USB access",
  soil_cable_exit: "Soil cable exit",
  antenna_clearance: "Antenna clearance",
  temp_humidity_airflow: "Temp/RH airflow",
  light_window: "Light window",
  button_access: "Button access",
  led_visibility: "LED visibility",
  debug_access: "Debug access",
  qr_label: "QR / label",
  strain_relief: "Strain relief",
  splash_protection: "Splash protection",
  condensation_path: "Condensation path",
  assembly: "Assembly",
  serviceability: "Serviceability",
  seasonal_storage: "Seasonal storage",
  material_uv: "Material / UV",
};

export const MECHANICAL_STATUS_LABEL: Record<MechanicalStatus, string> = {
  open: "Open",
  accepted: "Accepted",
  needs_id_review: "Needs ID review",
  needs_pcb_review: "Needs PCB review",
  prototype_test_required: "Prototype test required",
  resolved: "Resolved",
};

export const MECH_RISK_STATUS_LABEL: Record<MechRiskStatus, string> = {
  open: "Open",
  planned: "Planned",
  mitigated: "Mitigated",
  accepted: "Accepted",
  resolved: "Resolved",
};

export const PRIORITY_TONE: Record<MechanicalPriority, Tone> = {
  must: "red",
  should: "amber",
  could: "slate",
};

export const SEVERITY_TONE: Record<MechanicalSeverity, Tone> = {
  info: "blue",
  warning: "amber",
  critical: "red",
};

export const STATUS_TONE: Record<MechanicalStatus, Tone> = {
  open: "amber",
  accepted: "green",
  needs_id_review: "violet",
  needs_pcb_review: "blue",
  prototype_test_required: "orange",
  resolved: "green",
};
