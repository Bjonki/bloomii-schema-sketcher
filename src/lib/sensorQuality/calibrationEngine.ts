import { genId } from "@/data/ids";
import type {
  CalStage,
  SensorCalibrationProcedure,
  SensorTrustState,
  SensorType,
  SignalReadiness,
} from "./sensorQualityTypes";
import type { DataQualityRule } from "./sensorQualityTypes";
import { SENSOR_PRIMARY_SIGNAL, SENSOR_TYPES } from "./sensorQualityTypes";

/**
 * Calibration engine — per-sensor trust, grouping, factories and the mappings
 * used to spawn tests / FMEA items from calibration content. Pure + deterministic.
 */

// ---------- cross-module maps ----------

export const STAGE_TO_PHASE: Record<CalStage, string> = {
  module_prototype: "phase_module",
  pcb_bringup: "phase_pcb",
  enclosure_test: "phase_enclosure",
  greenhouse_test: "phase_greenhouse",
  pilot_precheck: "phase_pilot",
};

export const SENSOR_TO_TEST_CATEGORY: Record<SensorType, string> = {
  temperature: "sensor_temp_humidity",
  humidity: "sensor_temp_humidity",
  soil_moisture: "sensor_soil",
  light: "sensor_light",
  wifi_rssi: "connectivity_wifi",
  power_reboot: "power",
};

export const SENSOR_TO_FMEA_SUBSYSTEM: Record<SensorType, string> = {
  temperature: "temp_humidity_sensor",
  humidity: "temp_humidity_sensor",
  soil_moisture: "soil_probe",
  light: "light_sensor",
  wifi_rssi: "wifi_rf",
  power_reboot: "power",
};

// ---------- grouping ----------

export function proceduresForSensor(procedures: SensorCalibrationProcedure[], sensorType: SensorType): SensorCalibrationProcedure[] {
  return procedures.filter((p) => p.sensorType === sensorType);
}

export function rulesForSensor(rules: DataQualityRule[], sensorType: SensorType): DataQualityRule[] {
  const primary = SENSOR_PRIMARY_SIGNAL[sensorType];
  const extra: Record<SensorType, string[]> = {
    temperature: ["temperature_c"],
    humidity: ["humidity_percent"],
    soil_moisture: ["soil_moisture_raw", "soil_moisture_status"],
    light: ["light_level_raw", "light_status"],
    wifi_rssi: ["signal_strength", "connectivity_status"],
    power_reboot: ["power_status", "received_at"],
  };
  const signals = new Set([primary, ...(extra[sensorType] ?? [])]);
  return rules.filter((r) => signals.has(r.signal));
}

// ---------- trust ----------

export interface SensorTrust {
  sensorType: SensorType;
  readiness: SignalReadiness;
  calibrationStatus: SensorTrustState["calibrationStatus"];
  procedureCount: number;
  ruleCount: number;
  linkedTestIds: string[];
  linkedFmeaIds: string[];
  hasCalibration: boolean;
}

export function computeSensorTrust(
  sensorType: SensorType,
  procedures: SensorCalibrationProcedure[],
  rules: DataQualityRule[],
  trustStates: SensorTrustState[],
): SensorTrust {
  const procs = proceduresForSensor(procedures, sensorType);
  const state = trustStates.find((t) => t.sensorType === sensorType);
  return {
    sensorType,
    readiness: state?.readiness ?? "uncalibrated",
    calibrationStatus: state?.calibrationStatus ?? "uncalibrated",
    procedureCount: procs.length,
    ruleCount: rulesForSensor(rules, sensorType).length,
    linkedTestIds: [...new Set(procs.flatMap((p) => p.relatedTestCaseIds))],
    linkedFmeaIds: [...new Set(procs.flatMap((p) => p.relatedFmeaItemIds))],
    hasCalibration: procs.length > 0,
  };
}

export function computeAllSensorTrust(
  procedures: SensorCalibrationProcedure[],
  rules: DataQualityRule[],
  trustStates: SensorTrustState[],
): SensorTrust[] {
  return SENSOR_TYPES.map((s) => computeSensorTrust(s, procedures, rules, trustStates));
}

// ---------- summary ----------

export interface CalibrationSummary {
  procedures: number;
  rules: number;
  sensorsCovered: number;
  sensorsTotal: number;
  uncalibrated: number;
  pilotReady: number;
}

const READINESS_RANK: Record<SignalReadiness, number> = {
  uncalibrated: 0,
  prototype_checked: 1,
  enclosure_checked: 2,
  greenhouse_checked: 3,
  pilot_ready: 4,
};

export function summarizeCalibration(
  procedures: SensorCalibrationProcedure[],
  rules: DataQualityRule[],
  trustStates: SensorTrustState[],
): CalibrationSummary {
  const trust = computeAllSensorTrust(procedures, rules, trustStates);
  return {
    procedures: procedures.length,
    rules: rules.length,
    sensorsCovered: trust.filter((t) => t.hasCalibration).length,
    sensorsTotal: SENSOR_TYPES.length,
    uncalibrated: trust.filter((t) => READINESS_RANK[t.readiness] === 0).length,
    pilotReady: trust.filter((t) => t.readiness === "pilot_ready").length,
  };
}

// ---------- factory ----------

export function newCalibrationProcedure(patch: Partial<SensorCalibrationProcedure> = {}): SensorCalibrationProcedure {
  return {
    id: genId("cal"),
    code: patch.code ?? "CAL-NEW-001",
    sensorType: patch.sensorType ?? "temperature",
    title: patch.title ?? "New calibration procedure",
    purpose: patch.purpose ?? "",
    stage: patch.stage ?? "module_prototype",
    equipment: patch.equipment ?? [],
    setup: patch.setup ?? "",
    steps: patch.steps ?? [],
    dataToRecord: patch.dataToRecord ?? [],
    passCriteria: patch.passCriteria ?? "",
    failCriteria: patch.failCriteria ?? "",
    frequency: patch.frequency ?? "",
    relatedRequirementIds: patch.relatedRequirementIds ?? [],
    relatedBlockIds: patch.relatedBlockIds ?? [],
    relatedTestCaseIds: patch.relatedTestCaseIds ?? [],
    relatedFmeaItemIds: patch.relatedFmeaItemIds ?? [],
    notes: patch.notes ?? "",
  };
}
