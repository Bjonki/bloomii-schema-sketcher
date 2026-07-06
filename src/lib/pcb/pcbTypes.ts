/**
 * PCB Layout Constraints Generator — data model.
 *
 * Turns the Bloomii architecture, component mappings, environmental risks and
 * design decisions into a clear layout-constraints document + a simplified
 * visual zone guide for a PCB designer.
 *
 * This is NOT an autorouter, NOT a real PCB, and NOT a replacement for PCB
 * layout expertise. It produces guidance for a qualified PCB designer to review
 * and apply.
 */

export const PCB_DISCLAIMER =
  "PCB layout constraints for a designer to review — this is NOT an autorouter, NOT a real PCB layout, and NOT a substitute for PCB expertise. " +
  "A qualified PCB designer must apply engineering judgement and a review before manufacture.";

export type PcbConstraintCategory =
  | "board_outline"
  | "power"
  | "rf_antenna"
  | "sensor_placement"
  | "analog"
  | "digital"
  | "connector"
  | "debug"
  | "test_points"
  | "mechanical"
  | "environmental"
  | "enclosure"
  | "manufacturability"
  | "compliance_future";

export type PcbPriority = "must" | "should" | "could";
export type PcbSeverity = "info" | "warning" | "critical";
export type PcbConstraintStatus = "open" | "accepted" | "rejected" | "needs_expert_review";

/** A single PCB layout constraint. */
export interface PcbConstraint {
  id: string;
  title: string;
  category: PcbConstraintCategory;
  priority: PcbPriority;
  severity: PcbSeverity;
  appliesToBlockIds: string[];
  appliesToComponentIds: string[];
  appliesToNets: string[];
  description: string;
  rationale: string;
  implementationGuidance: string[];
  verificationMethod: string[];
  status: PcbConstraintStatus;
  notes: string;
}

export type PcbSide = "top" | "bottom" | "left" | "right" | "unknown";
export type EnclosureConcept = "hanging" | "shelf" | "wall_frame" | "unknown";

/** User-configurable board + enclosure concept driving the zone map. */
export interface PcbBoardConfig {
  widthMm: number;
  heightMm: number;
  enclosureConcept: EnclosureConcept;
  usbPortSide: PcbSide;
  soilCableExitSide: PcbSide;
  antennaEdgeSide: PcbSide;
  sensorExposureSide: PcbSide;
  debugAccessSide: PcbSide;
}

/** A conceptual board zone rendered by the zone map (normalised 0..100 units). */
export interface PcbZone {
  id: string;
  name: string;
  category: PcbConstraintCategory;
  edge: PcbSide | "center";
  x: number;
  y: number;
  w: number;
  h: number;
  /** RF keepout marker for the MCU/antenna zone. */
  keepout?: boolean;
  note?: string;
}

/** Summary counts for the PCB Constraints page cards. */
export interface PcbConstraintSummary {
  mustOpen: number;
  critical: number;
  needsExpertReview: number;
  linkedToUnmapped: number;
  total: number;
  accepted: number;
}

/** A single completeness warning from the constraint validation. */
export interface PcbValidationIssue {
  id: string;
  severity: PcbSeverity;
  message: string;
  recommendation: string;
}

export const CATEGORY_LABEL: Record<PcbConstraintCategory, string> = {
  board_outline: "Board outline",
  power: "Power",
  rf_antenna: "RF / antenna",
  sensor_placement: "Sensor placement",
  analog: "Analog",
  digital: "Digital",
  connector: "Connector",
  debug: "Debug",
  test_points: "Test points",
  mechanical: "Mechanical",
  environmental: "Environmental",
  enclosure: "Enclosure",
  manufacturability: "Manufacturability",
  compliance_future: "Compliance (future)",
};

export const PRIORITY_LABEL: Record<PcbPriority, string> = {
  must: "Must",
  should: "Should",
  could: "Could",
};

export const STATUS_LABEL: Record<PcbConstraintStatus, string> = {
  open: "Open",
  accepted: "Accepted",
  rejected: "Rejected",
  needs_expert_review: "Needs expert review",
};

export const SIDE_LABEL: Record<PcbSide, string> = {
  top: "Top",
  bottom: "Bottom",
  left: "Left",
  right: "Right",
  unknown: "Unknown",
};

export const ENCLOSURE_LABEL: Record<EnclosureConcept, string> = {
  hanging: "Hanging",
  shelf: "Shelf",
  wall_frame: "Wall / frame mounted",
  unknown: "Unknown",
};
