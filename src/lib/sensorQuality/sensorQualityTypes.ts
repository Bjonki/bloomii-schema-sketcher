import type { Tone } from "@/components/ui";

/**
 * Sensor Calibration + Data Quality — data model.
 *
 * Calibration procedures, plausibility rules, data-quality flags, field-test
 * log templates and drift notes so Bloomii never blindly trusts raw sensor
 * readings.
 *
 * Hardware-only. Conservative language. No false precision — categories and
 * ranges are review estimates until validated by testing.
 */

export const SENSOR_QUALITY_DISCLAIMER =
  "Sensor calibration + data-quality working document. Ranges/categories are conservative review estimates to be validated by testing — not calibrated instrument accuracy. Bloomii should flag and down-weight low-confidence signals, not present them as precise facts.";

// ---------- enums ----------

export const SENSOR_TYPES = ["temperature", "humidity", "soil_moisture", "light", "wifi_rssi", "power_reboot"] as const;
export type SensorType = (typeof SENSOR_TYPES)[number];

export const CAL_STAGES = ["module_prototype", "pcb_bringup", "enclosure_test", "greenhouse_test", "pilot_precheck"] as const;
export type CalStage = (typeof CAL_STAGES)[number];

export const SIGNAL_READINESS = ["uncalibrated", "prototype_checked", "enclosure_checked", "greenhouse_checked", "pilot_ready"] as const;
export type SignalReadiness = (typeof SIGNAL_READINESS)[number];

export const CALIBRATION_STATUSES = ["uncalibrated", "in_progress", "calibrated"] as const;
export type CalibrationStatus = (typeof CALIBRATION_STATUSES)[number];

export const RULE_TYPES = [
  "range_check",
  "rate_of_change",
  "missing_data",
  "stale_data",
  "implausible_combination",
  "sensor_error",
  "calibration_required",
  "drift_warning",
  "disconnected_probe",
  "saturation",
  "reboot_detected",
] as const;
export type RuleType = (typeof RULE_TYPES)[number];

export const RULE_SEVERITIES = ["info", "warning", "error", "critical"] as const;
export type RuleSeverity = (typeof RULE_SEVERITIES)[number];

export const RULE_STATUSES = ["draft", "active", "deferred"] as const;
export type RuleStatus = (typeof RULE_STATUSES)[number];

export const QUALITY_FLAGS = [
  "ok",
  "low_confidence",
  "calibration_required",
  "sensor_error",
  "stale",
  "saturated",
  "disconnected",
  "implausible",
  "estimated",
  "unknown",
] as const;
export type QualityFlag = (typeof QUALITY_FLAGS)[number];

export const LOG_FORMATS = ["csv", "markdown"] as const;
export type LogFormat = (typeof LOG_FORMATS)[number];

// ---------- entities ----------

export interface SensorCalibrationProcedure {
  id: string;
  code: string;
  sensorType: SensorType;
  title: string;
  purpose: string;
  stage: CalStage;
  equipment: string[];
  setup: string;
  steps: string[];
  dataToRecord: string[];
  passCriteria: string;
  failCriteria: string;
  frequency: string;
  relatedRequirementIds: string[];
  relatedBlockIds: string[];
  relatedTestCaseIds: string[];
  relatedFmeaItemIds: string[];
  notes: string;
}

export interface DataQualityRule {
  id: string;
  ruleCode: string;
  signal: string;
  title: string;
  description: string;
  ruleType: RuleType;
  severity: RuleSeverity;
  conditionDescription: string;
  firmwareImplication: string;
  telemetryImplication: string;
  appImplication: string;
  testMethod: string;
  status: RuleStatus;
  notes: string;
}

export interface SensorQualityFlag {
  id: string;
  fieldName: string;
  flagValue: QualityFlag;
  meaning: string;
  recommendedUserHandling: string;
  recommendedDeveloperHandling: string;
}

export interface CalibrationLogTemplate {
  id: string;
  title: string;
  sensorType: SensorType;
  fileBaseName: string;
  fields: string[];
  exportFormat: LogFormat;
}

export interface PlausibilityRange {
  id: string;
  signal: string;
  sensorType: SensorType;
  unit: string;
  minPlausible: number;
  maxPlausible: number;
  warnLow: number;
  warnHigh: number;
  maxRateOfChangePerMin: number;
  missingDataBehavior: string;
  fallbackBehavior: string;
  notes: string;
}

export interface SensorTrustState {
  sensorType: SensorType;
  readiness: SignalReadiness;
  calibrationStatus: CalibrationStatus;
  notes: string;
}

// ---------- warnings ----------

export interface SensorQualityWarning {
  id: string;
  severity: RuleSeverity;
  code: string;
  sensorType?: SensorType;
  message: string;
  recommendation: string;
}

// ---------- label maps ----------

export const SENSOR_TYPE_LABEL: Record<SensorType, string> = {
  temperature: "Air temperature",
  humidity: "Relative humidity",
  soil_moisture: "Soil moisture",
  light: "Light / lux",
  wifi_rssi: "Wi-Fi RSSI",
  power_reboot: "Power / reboot",
};

export const CAL_STAGE_LABEL: Record<CalStage, string> = {
  module_prototype: "Module prototype",
  pcb_bringup: "PCB bring-up",
  enclosure_test: "Enclosure test",
  greenhouse_test: "Greenhouse test",
  pilot_precheck: "Pilot pre-check",
};

export const SIGNAL_READINESS_LABEL: Record<SignalReadiness, string> = {
  uncalibrated: "Uncalibrated",
  prototype_checked: "Prototype-checked",
  enclosure_checked: "Enclosure-checked",
  greenhouse_checked: "Greenhouse-checked",
  pilot_ready: "Pilot-ready",
};

export const SIGNAL_READINESS_TONE: Record<SignalReadiness, Tone> = {
  uncalibrated: "red",
  prototype_checked: "amber",
  enclosure_checked: "amber",
  greenhouse_checked: "blue",
  pilot_ready: "green",
};

export const CALIBRATION_STATUS_LABEL: Record<CalibrationStatus, string> = {
  uncalibrated: "Uncalibrated",
  in_progress: "In progress",
  calibrated: "Calibrated (checked)",
};

export const RULE_TYPE_LABEL: Record<RuleType, string> = {
  range_check: "Range check",
  rate_of_change: "Rate of change",
  missing_data: "Missing data",
  stale_data: "Stale data",
  implausible_combination: "Implausible combination",
  sensor_error: "Sensor error",
  calibration_required: "Calibration required",
  drift_warning: "Drift warning",
  disconnected_probe: "Disconnected probe",
  saturation: "Saturation",
  reboot_detected: "Reboot detected",
};

export const RULE_STATUS_LABEL: Record<RuleStatus, string> = {
  draft: "Draft",
  active: "Active",
  deferred: "Deferred",
};

export const QUALITY_FLAG_LABEL: Record<QualityFlag, string> = {
  ok: "OK",
  low_confidence: "Low confidence",
  calibration_required: "Calibration required",
  sensor_error: "Sensor error",
  stale: "Stale",
  saturated: "Saturated",
  disconnected: "Disconnected",
  implausible: "Implausible",
  estimated: "Estimated",
  unknown: "Unknown",
};

export const SEVERITY_TONE: Record<RuleSeverity, Tone> = {
  info: "blue",
  warning: "amber",
  error: "orange",
  critical: "red",
};

export const RULE_STATUS_TONE: Record<RuleStatus, Tone> = {
  draft: "amber",
  active: "green",
  deferred: "slate",
};

/** Which signal (telemetry-field name) a sensor primarily maps to. */
export const SENSOR_PRIMARY_SIGNAL: Record<SensorType, string> = {
  temperature: "temperature_c",
  humidity: "humidity_percent",
  soil_moisture: "soil_moisture_raw",
  light: "light_level_raw",
  wifi_rssi: "signal_strength",
  power_reboot: "power_status",
};
