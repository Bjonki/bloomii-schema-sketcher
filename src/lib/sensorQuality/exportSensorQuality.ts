import { toCsv } from "@/lib/export/exportTypes";
import {
  CAL_STAGE_LABEL,
  QUALITY_FLAG_LABEL,
  RULE_STATUS_LABEL,
  RULE_TYPE_LABEL,
  SENSOR_QUALITY_DISCLAIMER,
  SENSOR_TYPE_LABEL,
  SIGNAL_READINESS_LABEL,
  type CalibrationLogTemplate,
  type DataQualityRule,
  type SensorCalibrationProcedure,
  type SensorQualityFlag,
  type SensorQualityWarning,
} from "./sensorQualityTypes";
import { rulesBySignal } from "./dataQualityRules";
import type { SensorTrust } from "./calibrationEngine";

/**
 * Sensor-quality exports.
 *
 * 1. sensor_calibration_plan.md
 * 2. data_quality_rules.md
 * 3. firmware_data_quality_flags.md
 * 4. calibration log templates (individual CSVs + combined markdown)
 * 5. sensor_trust_readiness.md
 */

// ---------- 1. sensor_calibration_plan.md ----------

export function exportCalibrationPlan(procedures: SensorCalibrationProcedure[]): string {
  const L: string[] = [];
  L.push("# Bloomii Sensor Calibration Plan");
  L.push("");
  L.push(`> ${SENSOR_QUALITY_DISCLAIMER}`);
  L.push("");
  const bySensor = new Map<string, SensorCalibrationProcedure[]>();
  for (const p of procedures) {
    const arr = bySensor.get(p.sensorType) ?? [];
    arr.push(p);
    bySensor.set(p.sensorType, arr);
  }
  for (const [sensor, procs] of bySensor) {
    L.push(`## ${SENSOR_TYPE_LABEL[sensor as keyof typeof SENSOR_TYPE_LABEL]}`);
    for (const p of procs) {
      L.push(`### ${p.code} — ${p.title} (${CAL_STAGE_LABEL[p.stage]})`);
      L.push(`- **Purpose:** ${p.purpose}`);
      if (p.equipment.length) L.push(`- **Equipment:** ${p.equipment.join("; ")}`);
      if (p.setup) L.push(`- **Setup:** ${p.setup}`);
      if (p.steps.length) {
        L.push("- **Steps:**");
        for (const s of p.steps) L.push(`  - ${s}`);
      }
      if (p.dataToRecord.length) L.push(`- **Record:** ${p.dataToRecord.join("; ")}`);
      L.push(`- **Pass:** ${p.passCriteria}`);
      L.push(`- **Fail:** ${p.failCriteria}`);
      L.push(`- **Frequency:** ${p.frequency}`);
      if (p.relatedTestCaseIds.length) L.push(`- **Tests:** ${p.relatedTestCaseIds.join(", ")}`);
      L.push("");
    }
  }
  return L.join("\n");
}

// ---------- 2. data_quality_rules.md ----------

export function exportDataQualityRulesMarkdown(rules: DataQualityRule[]): string {
  const L: string[] = [];
  L.push("# Bloomii Data-Quality Rules");
  L.push("");
  L.push(`> ${SENSOR_QUALITY_DISCLAIMER}`);
  L.push("");
  L.push("| Code | Signal | Type | Severity | Condition | Status |");
  L.push("| --- | --- | --- | --- | --- | --- |");
  for (const r of rules) L.push(`| ${r.ruleCode} | ${r.signal} | ${RULE_TYPE_LABEL[r.ruleType]} | ${r.severity} | ${r.conditionDescription} | ${RULE_STATUS_LABEL[r.status]} |`);
  L.push("");
  for (const { signal, rules: rs } of rulesBySignal(rules)) {
    L.push(`## ${signal}`);
    for (const r of rs) {
      L.push(`### ${r.ruleCode} — ${r.title}`);
      L.push(`- ${r.description}`);
      L.push(`- **Firmware:** ${r.firmwareImplication}`);
      L.push(`- **Telemetry:** ${r.telemetryImplication}`);
      L.push(`- **App:** ${r.appImplication}`);
      if (r.testMethod) L.push(`- **Test:** ${r.testMethod}`);
      L.push("");
    }
  }
  return L.join("\n");
}

// ---------- 3. firmware_data_quality_flags.md ----------

export function exportFirmwareDataQualityFlags(flags: SensorQualityFlag[], rules: DataQualityRule[]): string {
  const L: string[] = [];
  L.push("# Firmware Data-Quality Flags");
  L.push("");
  L.push(`> ${SENSOR_QUALITY_DISCLAIMER}`);
  L.push("");
  L.push("## Flag values");
  L.push("| Flag | Field | Meaning | Developer handling |");
  L.push("| --- | --- | --- | --- |");
  for (const f of flags) L.push(`| ${QUALITY_FLAG_LABEL[f.flagValue]} | ${f.fieldName} | ${f.meaning} | ${f.recommendedDeveloperHandling} |`);
  L.push("");
  L.push("## Firmware implications (from data-quality rules)");
  for (const r of rules) {
    if (!r.firmwareImplication) continue;
    L.push(`- **${r.ruleCode}** (${r.signal}): ${r.firmwareImplication}`);
  }
  L.push("");
  L.push("> Recommendations must NOT use a low-confidence / stale / disconnected / implausible signal without surfacing the flag.");
  return L.join("\n");
}

// ---------- 4. calibration log templates ----------

export function buildLogTemplateCsv(template: CalibrationLogTemplate): string {
  // Header row + one empty example row for the user to fill in.
  return toCsv(template.fields, [template.fields.map(() => "")]);
}

export function buildLogTemplateMarkdown(template: CalibrationLogTemplate): string {
  const L: string[] = [];
  L.push(`# ${template.title}`);
  L.push("");
  L.push(`| ${template.fields.join(" | ")} |`);
  L.push(`| ${template.fields.map(() => "---").join(" | ")} |`);
  L.push(`| ${template.fields.map(() => "").join(" | ")} |`);
  return L.join("\n");
}

export function exportCalibrationLogTemplatesMarkdown(templates: CalibrationLogTemplate[]): string {
  const L: string[] = [];
  L.push("# Bloomii Calibration Log Templates");
  L.push("");
  L.push(`> ${SENSOR_QUALITY_DISCLAIMER}`);
  L.push("");
  for (const t of templates) {
    L.push(`## ${t.title} (${t.fileBaseName}.csv)`);
    L.push(`- Sensor: ${SENSOR_TYPE_LABEL[t.sensorType]}`);
    L.push(`- Columns: ${t.fields.join(", ")}`);
    L.push("");
  }
  return L.join("\n");
}

// ---------- 5. sensor_trust_readiness.md ----------

export function exportSensorTrustReadiness(trust: SensorTrust[], warnings: SensorQualityWarning[]): string {
  const L: string[] = [];
  L.push("# Bloomii Sensor Trust Readiness");
  L.push("");
  L.push(`> ${SENSOR_QUALITY_DISCLAIMER}`);
  L.push("");
  L.push("| Sensor | Readiness | Calibration | Procedures | Rules | Tests | FMEA |");
  L.push("| --- | --- | --- | --- | --- | --- | --- |");
  for (const t of trust) {
    L.push(`| ${SENSOR_TYPE_LABEL[t.sensorType]} | ${SIGNAL_READINESS_LABEL[t.readiness]} | ${t.calibrationStatus} | ${t.procedureCount} | ${t.ruleCount} | ${t.linkedTestIds.length} | ${t.linkedFmeaIds.length} |`);
  }
  L.push("");
  L.push("## Open sensor-quality warnings");
  if (warnings.length === 0) L.push("_No open warnings._");
  else for (const wn of warnings) L.push(`- **${wn.severity.toUpperCase()}**: ${wn.message} → ${wn.recommendation}`);
  L.push("");
  return L.join("\n");
}
