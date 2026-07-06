import type { Tone } from "@/components/ui";

/**
 * Hardware FMEA — Failure Mode and Effects Analysis data model.
 *
 * An engineering-grade FMEA for the Bloomii MVP hardware: failure modes,
 * effects, causes, S/O/D scoring, RPN, criticality, mitigations, links to
 * tests/PCB constraints/requirements/revisions, and mitigation status.
 *
 * Hardware-only. Local-first. Conservative engineering language. Nothing here
 * claims certification, safety approval or that a risk is resolved.
 */

export const FMEA_DISCLAIMER =
  "Engineering FMEA working document. Scores are review estimates, not certified safety analysis — this does NOT claim certification or safety approval. A qualified engineer must review before manufacture.";

// ---------- enums ----------

export const FMEA_SUBSYSTEMS = [
  "power",
  "usb_c",
  "regulator",
  "esp32_mcu",
  "wifi_rf",
  "temp_humidity_sensor",
  "light_sensor",
  "soil_probe",
  "soil_connector",
  "analog_frontend",
  "firmware",
  "telemetry",
  "enclosure",
  "mechanical",
  "manufacturing",
  "user_handling",
  "environmental",
  "compliance_future",
] as const;
export type FmeaSubsystem = (typeof FMEA_SUBSYSTEMS)[number];

export const CRITICALITIES = ["low", "medium", "high", "critical"] as const;
export type Criticality = (typeof CRITICALITIES)[number];

export const MITIGATION_STATUSES = [
  "not_started",
  "planned",
  "implemented",
  "verified",
  "accepted_risk",
  "deferred",
] as const;
export type MitigationStatus = (typeof MITIGATION_STATUSES)[number];

export const FMEA_DUE_STAGES = [
  "before_schematic_review",
  "before_pcb_layout",
  "before_pcb_manufacture",
  "before_bringup",
  "before_greenhouse_test",
  "before_pilot",
  "future",
] as const;
export type FmeaDueStage = (typeof FMEA_DUE_STAGES)[number];

/** A 1–10 FMEA score. */
export type Score = number;

// ---------- entity ----------

export interface FmeaItem {
  id: string;
  fmeaCode: string;
  subsystem: FmeaSubsystem;
  function: string;
  failureMode: string;
  effect: string;
  severity: Score;
  potentialCauses: string[];
  occurrence: Score;
  currentControls: string;
  detection: Score;
  rpn: number;
  criticality: Criticality;
  recommendedMitigations: string[];
  mitigationStatus: MitigationStatus;
  linkedRequirementIds: string[];
  linkedBlockIds: string[];
  linkedComponentIds: string[];
  linkedNetIds: string[];
  linkedPcbConstraintIds: string[];
  linkedTestCaseIds: string[];
  linkedExpertFeedbackIds: string[];
  linkedRevisionIds: string[];
  owner: string;
  dueStage: FmeaDueStage;
  verificationEvidence: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

// ---------- label maps ----------

export const SUBSYSTEM_LABEL: Record<FmeaSubsystem, string> = {
  power: "Power",
  usb_c: "USB-C",
  regulator: "Regulator",
  esp32_mcu: "ESP32 / MCU",
  wifi_rf: "Wi-Fi / RF",
  temp_humidity_sensor: "Temp / Humidity sensor",
  light_sensor: "Light sensor",
  soil_probe: "Soil probe",
  soil_connector: "Soil connector",
  analog_frontend: "Analog front-end",
  firmware: "Firmware",
  telemetry: "Telemetry",
  enclosure: "Enclosure",
  mechanical: "Mechanical",
  manufacturing: "Manufacturing",
  user_handling: "User handling",
  environmental: "Environmental",
  compliance_future: "Compliance / scope",
};

export const CRITICALITY_LABEL: Record<Criticality, string> = {
  low: "Low",
  medium: "Medium",
  high: "High",
  critical: "Critical",
};

export const CRITICALITY_TONE: Record<Criticality, Tone> = {
  low: "slate",
  medium: "amber",
  high: "orange",
  critical: "red",
};

export const MITIGATION_STATUS_LABEL: Record<MitigationStatus, string> = {
  not_started: "Not started",
  planned: "Planned",
  implemented: "Implemented",
  verified: "Verified",
  accepted_risk: "Accepted risk",
  deferred: "Deferred",
};

export const MITIGATION_STATUS_TONE: Record<MitigationStatus, Tone> = {
  not_started: "red",
  planned: "amber",
  implemented: "blue",
  verified: "green",
  accepted_risk: "violet",
  deferred: "slate",
};

export const FMEA_DUE_STAGE_LABEL: Record<FmeaDueStage, string> = {
  before_schematic_review: "Before schematic review",
  before_pcb_layout: "Before PCB layout",
  before_pcb_manufacture: "Before PCB manufacture",
  before_bringup: "Before bring-up",
  before_greenhouse_test: "Before greenhouse test",
  before_pilot: "Before pilot",
  future: "Future",
};

/** Mitigation statuses that mean the risk is NOT actively open. */
export const RESOLVED_MITIGATION_STATUSES: MitigationStatus[] = ["verified", "accepted_risk", "deferred"];
