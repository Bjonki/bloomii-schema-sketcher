import type { Project } from "@/types/schema";
import type { TelemetryContract } from "@/lib/telemetry";
import { genId } from "@/data/ids";
import type {
  DataQualityRule,
  PlausibilityRange,
  QualityFlag,
  SensorCalibrationProcedure,
  SensorQualityWarning,
  SensorTrustState,
  SensorType,
} from "./sensorQualityTypes";
import { SENSOR_TYPES, SENSOR_TYPE_LABEL } from "./sensorQualityTypes";
import { proceduresForSensor } from "./calibrationEngine";

/**
 * Data-quality rules: grouping, validation, readiness and plausibility
 * evaluation. Pure + deterministic.
 */

export interface SensorQualityDeps {
  project: Project;
  telemetryContract: TelemetryContract;
  procedures: SensorCalibrationProcedure[];
  rules: DataQualityRule[];
  plausibilityRanges: PlausibilityRange[];
  trustStates: SensorTrustState[];
}

// ---------- grouping ----------

export function rulesBySignal(rules: DataQualityRule[]): { signal: string; rules: DataQualityRule[] }[] {
  const map = new Map<string, DataQualityRule[]>();
  for (const r of rules) {
    const arr = map.get(r.signal) ?? [];
    arr.push(r);
    map.set(r.signal, arr);
  }
  return [...map.entries()].map(([signal, rs]) => ({ signal, rules: rs }));
}

// ---------- validation ----------

const CORE_SIGNALS = ["temperature_c", "humidity_percent", "soil_moisture_raw", "light_level_raw", "signal_strength", "received_at"];

function w(severity: SensorQualityWarning["severity"], code: string, message: string, recommendation: string, sensorType?: SensorType): SensorQualityWarning {
  return { id: code, severity, code, message, recommendation, sensorType };
}

function telemetryHasField(contract: TelemetryContract, name: string): boolean {
  return [...contract.telemetryFields, ...contract.statusFields, ...contract.derivedFields].some((f) => f.name === name);
}

export function validateSensorQuality(deps: SensorQualityDeps): SensorQualityWarning[] {
  const { project, telemetryContract, procedures, rules } = deps;
  const out: SensorQualityWarning[] = [];

  // 1. Each sensor should have a calibration procedure.
  for (const s of SENSOR_TYPES) {
    if (proceduresForSensor(procedures, s).length === 0) out.push(w("warning", `no_calibration_${s}`, `${SENSOR_TYPE_LABEL[s]} has no calibration procedure.`, "Add a calibration/plausibility procedure for this sensor.", s));
  }

  // 2. Each present core telemetry field should have a data-quality rule.
  for (const sig of CORE_SIGNALS) {
    if (telemetryHasField(telemetryContract, sig) && !rules.some((r) => r.signal === sig)) {
      out.push(w("warning", `no_rule_${sig}`, `Telemetry field "${sig}" has no data-quality rule.`, "Add a range/missing/stale rule for this field."));
    }
  }

  // 3. Soil dry/wet test.
  const soilProcs = proceduresForSensor(procedures, "soil_moisture");
  if (!soilProcs.some((p) => p.relatedTestCaseIds.includes("tc_m_soil_drywet") || /dry\s*\/?\s*wet/i.test(p.title))) {
    out.push(w("warning", "soil_no_dry_wet", "Soil moisture has no dry/wet test.", "Add a dry/wet category calibration (CAL-SOIL-001).", "soil_moisture"));
  }

  // 4. Light saturation test (only if the light sensor is included).
  const lightIncluded = project.blocks.some((b) => b.id === "light_sensor" && b.status !== "excluded");
  if (lightIncluded && !rules.some((r) => r.ruleType === "saturation" && (r.signal === "light_level_raw" || r.signal === "light_status"))) {
    out.push(w("warning", "light_no_saturation", "Light sensor is included but has no saturation rule/test.", "Add a light saturation rule (DQR-LIGHT-001) + range test.", "light"));
  }

  // 5. Temp/RH enclosure bias test.
  const tempProcs = proceduresForSensor(procedures, "temperature");
  if (!tempProcs.some((p) => p.stage === "enclosure_test" || p.relatedTestCaseIds.includes("tc_e_temp_bias"))) {
    out.push(w("warning", "temp_no_enclosure_bias", "Temp/RH has no enclosure-bias test.", "Add a direct-sun / enclosure-bias procedure (CAL-TEMP-002).", "temperature"));
  }

  // 6. Wi-Fi RSSI test.
  if (proceduresForSensor(procedures, "wifi_rssi").length === 0) {
    out.push(w("warning", "wifi_no_rssi", "Wi-Fi has no RSSI test.", "Add a greenhouse RSSI + reconnect procedure (CAL-WIFI-001).", "wifi_rssi"));
  }

  // 7. Stale-data behaviour.
  const hasStaleRule = rules.some((r) => r.ruleType === "stale_data");
  const hasMissingBehavior = deps.plausibilityRanges.some((p) => p.missingDataBehavior.trim().length > 0);
  if (!hasStaleRule && !hasMissingBehavior) out.push(w("error", "no_stale_behavior", "No stale-data behaviour is defined.", "Add a stale-data rule (DQR-TEL-001) and missing-data behaviour."));

  return out;
}

// ---------- readiness ----------

export interface SensorQualityReadiness {
  score: number;
  criticalOrError: number;
  warnings: number;
  uncalibrated: number;
  label: string;
}

export function computeSensorQualityReadiness(deps: SensorQualityDeps): SensorQualityReadiness {
  const warnings = validateSensorQuality(deps);
  const criticalOrError = warnings.filter((x) => x.severity === "critical" || x.severity === "error").length;
  const warn = warnings.filter((x) => x.severity === "warning").length;
  const uncalibrated = deps.trustStates.filter((t) => t.readiness === "uncalibrated").length;
  const score = Math.max(0, Math.min(100, 100 - criticalOrError * 18 - warn * 6 - uncalibrated * 3));
  const label = criticalOrError > 0
    ? `${criticalOrError} data-quality gap(s) to close before pilot.`
    : warn > 0
      ? `${warn} sensor(s) still need a calibration/plausibility plan.`
      : "Core sensor-quality plans are in place (review estimate, not calibrated accuracy).";
  return { score, criticalOrError, warnings: warn, uncalibrated, label };
}

// ---------- plausibility evaluation ----------

/** Classify a single value against a plausibility range → a quality flag. */
export function evaluatePlausibility(range: PlausibilityRange, value: number): QualityFlag {
  if (!Number.isFinite(value)) return "unknown";
  if (value < range.minPlausible || value > range.maxPlausible) return "implausible";
  if (value < range.warnLow || value > range.warnHigh) return "low_confidence";
  return "ok";
}

// ---------- factory ----------

export function newDataQualityRule(patch: Partial<DataQualityRule> = {}): DataQualityRule {
  return {
    id: genId("dqr"),
    ruleCode: patch.ruleCode ?? "DQR-NEW-001",
    signal: patch.signal ?? "temperature_c",
    title: patch.title ?? "New data-quality rule",
    description: patch.description ?? "",
    ruleType: patch.ruleType ?? "range_check",
    severity: patch.severity ?? "warning",
    conditionDescription: patch.conditionDescription ?? "",
    firmwareImplication: patch.firmwareImplication ?? "",
    telemetryImplication: patch.telemetryImplication ?? "",
    appImplication: patch.appImplication ?? "",
    testMethod: patch.testMethod ?? "",
    status: patch.status ?? "draft",
    notes: patch.notes ?? "",
  };
}
