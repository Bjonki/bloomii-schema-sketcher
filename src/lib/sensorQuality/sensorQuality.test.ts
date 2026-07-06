import { describe, expect, it } from "vitest";
import { createDefaultBloomiiProject } from "@/data/defaultProject";
import { buildDefaultTelemetryContract } from "@/lib/telemetry";
import {
  buildDefaultCalibrationProcedures,
  buildDefaultDataQualityRules,
  buildDefaultLogTemplates,
  buildDefaultPlausibilityRanges,
  buildDefaultTrustStates,
  buildLogTemplateCsv,
  computeAllSensorTrust,
  computeSensorQualityReadiness,
  evaluatePlausibility,
  exportCalibrationPlan,
  exportDataQualityRulesMarkdown,
  proceduresForSensor,
  summarizeCalibration,
  validateSensorQuality,
  type SensorQualityDeps,
} from "./index";

function deps(): SensorQualityDeps {
  const project = createDefaultBloomiiProject();
  return {
    project,
    telemetryContract: buildDefaultTelemetryContract(project),
    procedures: buildDefaultCalibrationProcedures(),
    rules: buildDefaultDataQualityRules(),
    plausibilityRanges: buildDefaultPlausibilityRanges(),
    trustStates: buildDefaultTrustStates(),
  };
}

describe("defaults", () => {
  it("are deterministic with unique ids", () => {
    const a = buildDefaultCalibrationProcedures();
    const b = buildDefaultCalibrationProcedures();
    expect(a).toEqual(b);
    expect(a.length).toBe(10);
    expect(new Set(a.map((p) => p.id)).size).toBe(a.length);
    expect(buildDefaultDataQualityRules().length).toBe(13);
    expect(buildDefaultLogTemplates().length).toBe(7);
  });

  it("covers every sensor with at least one procedure", () => {
    const procs = buildDefaultCalibrationProcedures();
    for (const s of ["temperature", "humidity", "soil_moisture", "light", "wifi_rssi", "power_reboot"] as const) {
      expect(proceduresForSensor(procs, s).length).toBeGreaterThan(0);
    }
  });
});

describe("validation", () => {
  it("passes on the default set (no error-level gaps)", () => {
    const warnings = validateSensorQuality(deps());
    expect(warnings.some((w) => w.severity === "error" || w.severity === "critical")).toBe(false);
  });

  it("warns when soil dry/wet calibration is removed", () => {
    const d = deps();
    d.procedures = d.procedures.filter((p) => p.code !== "CAL-SOIL-001");
    const warnings = validateSensorQuality(d);
    expect(warnings.some((w) => w.code === "soil_no_dry_wet")).toBe(true);
  });

  it("errors when stale-data behaviour is entirely removed", () => {
    const d = deps();
    d.rules = d.rules.filter((r) => r.ruleType !== "stale_data");
    d.plausibilityRanges = d.plausibilityRanges.map((p) => ({ ...p, missingDataBehavior: "" }));
    const warnings = validateSensorQuality(d);
    expect(warnings.some((w) => w.code === "no_stale_behavior" && w.severity === "error")).toBe(true);
  });
});

describe("trust + readiness", () => {
  it("computes trust for all six sensors", () => {
    const d = deps();
    const trust = computeAllSensorTrust(d.procedures, d.rules, d.trustStates);
    expect(trust.length).toBe(6);
    expect(trust.every((t) => t.hasCalibration)).toBe(true);
  });

  it("summarizes and scores readiness", () => {
    const d = deps();
    const s = summarizeCalibration(d.procedures, d.rules, d.trustStates);
    expect(s.sensorsCovered).toBe(6);
    const r = computeSensorQualityReadiness(d);
    expect(r.score).toBeGreaterThanOrEqual(0);
    expect(r.score).toBeLessThanOrEqual(100);
  });
});

describe("plausibility", () => {
  it("flags implausible and low-confidence values", () => {
    const range = buildDefaultPlausibilityRanges().find((p) => p.signal === "humidity_percent")!;
    expect(evaluatePlausibility(range, 50)).toBe("ok");
    expect(evaluatePlausibility(range, 10)).toBe("low_confidence");
    expect(evaluatePlausibility(range, 120)).toBe("implausible");
  });
});

describe("exports", () => {
  it("renders plan, rules and a log CSV", () => {
    expect(exportCalibrationPlan(buildDefaultCalibrationProcedures())).toContain("# Bloomii Sensor Calibration Plan");
    expect(exportDataQualityRulesMarkdown(buildDefaultDataQualityRules())).toContain("# Bloomii Data-Quality Rules");
    const csv = buildLogTemplateCsv(buildDefaultLogTemplates()[0]);
    expect(csv.split("\r\n")[0]).toContain("timestamp");
  });
});
