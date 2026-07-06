import type { Project } from "@/types/schema";
import type { TelemetryContract, TelemetryValidationIssue } from "./telemetryTypes";
import { allDeviceFields } from "./telemetryTypes";

/**
 * Telemetry contract validation — aligns the contract with the hardware and
 * flags gaps. Warnings only; never blocks generation.
 */

/** Map a design block id to the telemetry field(s) that carry its data. */
const BLOCK_FIELD_MAP: { blockId: string; fields: string[]; label: string }[] = [
  { blockId: "temp_humidity", fields: ["temperature_c", "humidity_percent"], label: "temp/humidity sensor" },
  { blockId: "light_sensor", fields: ["light_level_raw", "light_status"], label: "light sensor" },
  { blockId: "soil_connector", fields: ["soil_moisture_raw", "soil_moisture_status"], label: "soil probe" },
  { blockId: "battery_sense", fields: ["battery_percent"], label: "battery sense" },
];

function hasBlock(project: Project, id: string): boolean {
  return project.blocks.some((b) => b.id === id && b.status !== "excluded");
}

export function validateTelemetryContract(project: Project, contract: TelemetryContract): TelemetryValidationIssue[] {
  const issues: TelemetryValidationIssue[] = [];
  const push = (id: string, severity: TelemetryValidationIssue["severity"], message: string, recommendation: string) => {
    issues.push({ id, severity, message, recommendation });
  };

  const fields = allDeviceFields(contract);
  const has = (name: string) => fields.some((f) => f.name === name) || contract.derivedFields.some((f) => f.name === name);
  const fieldNames = new Set(fields.map((f) => f.name));

  // Hardware has a sensor but telemetry lacks a field.
  for (const m of BLOCK_FIELD_MAP) {
    if (hasBlock(project, m.blockId)) {
      const missing = m.fields.filter((f) => !fieldNames.has(f));
      if (missing.length) push(`hw_field_missing_${m.blockId}`, "warning", `Hardware has a ${m.label} but telemetry lacks: ${missing.join(", ")}.`, "Add the missing telemetry field(s).");
    }
  }

  // Telemetry has a field for excluded hardware.
  for (const m of BLOCK_FIELD_MAP) {
    const excluded = project.blocks.some((b) => b.id === m.blockId && b.status === "excluded");
    if (excluded) {
      const present = m.fields.filter((f) => fieldNames.has(f) && !fields.find((x) => x.name === f)?.future);
      if (present.length) push(`field_for_excluded_${m.blockId}`, "info", `Telemetry has field(s) for excluded ${m.label}: ${present.join(", ")}.`, "Mark them optional/future or remove them.");
    }
  }

  // Soil status without raw.
  if (fieldNames.has("soil_moisture_status") && !fieldNames.has("soil_moisture_raw")) {
    push("soil_status_no_raw", "warning", "soil_moisture_status is present but soil_moisture_raw is not.", "Include the raw value for calibration + analysis.");
  }

  // Core contract checks.
  if (!has("payload_version")) push("no_payload_version", "warning", "No payload_version field.", "Add payload_version for forward compatibility.");
  if (!has("firmware_version")) push("no_firmware_version", "warning", "No firmware_version field.", "Add firmware_version for fleet debugging.");
  if (!has("received_at")) push("no_received_at", "critical", "No backend received_at strategy.", "Add a backend-generated received_at — it is authoritative for freshness.");
  if (contract.freshnessRules.length === 0) push("no_freshness", "warning", "No freshness rules defined.", "Define fresh/delayed/stale/offline windows.");
  if (!fieldNames.has("sensor_status")) push("no_sensor_status", "warning", "No sensor_status field.", "Add sensor_status so partial sensor failures are visible.");

  // Offline state support.
  const hasOffline = contract.freshnessRules.some((r) => r.state === "offline") && fieldNames.has("connectivity_status");
  if (!hasOffline) push("no_offline_state", "warning", "No offline-state support.", "Add an offline freshness rule + connectivity_status so stale data is not shown as current.");

  return issues;
}

/** True when the contract has no critical gaps. */
export function telemetryContractReady(project: Project, contract: TelemetryContract): boolean {
  return validateTelemetryContract(project, contract).every((i) => i.severity !== "critical");
}
