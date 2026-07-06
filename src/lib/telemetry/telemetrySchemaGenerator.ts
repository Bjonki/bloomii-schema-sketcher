import type { TelemetryContract, TelemetryField } from "./telemetryTypes";
import {
  CONNECTIVITY_STATUS,
  LIGHT_STATUS,
  POWER_STATUS,
  SENSOR_STATUS,
  SOIL_MOISTURE_STATUS,
  TELEMETRY_DISCLAIMER,
  devicePayloadFields,
} from "./telemetryTypes";

/**
 * Telemetry schema generators — TypeScript types, Zod schema, OpenAPI and SQL.
 * Deterministic text output; nothing here is executed.
 */

const ENUM_TYPE_NAME: Record<string, string> = {
  power_status: "PowerStatus",
  connectivity_status: "ConnectivityStatus",
  sensor_status: "SensorStatus",
  soil_moisture_status: "SoilMoistureStatus",
  light_status: "LightStatus",
};

function tsBase(f: TelemetryField): string {
  switch (f.type) {
    case "string":
    case "timestamp":
      return "string";
    case "number":
    case "integer":
      return "number";
    case "boolean":
      return "boolean";
    case "object":
      return "Record<string, unknown>";
    case "enum":
      return ENUM_TYPE_NAME[f.name] ?? (f.allowedValues ? f.allowedValues.map((v) => `"${v}"`).join(" | ") : "string");
  }
}

function tsType(f: TelemetryField): string {
  const base = tsBase(f);
  return f.nullable ? `${base} | null` : base;
}

function unionType(name: string, values: readonly string[]): string {
  return `export type ${name} = ${values.map((v) => `"${v}"`).join(" | ")};`;
}

/** Generate the TypeScript types for the payload + ingestion response. */
export function generateTypeScriptTypes(contract: TelemetryContract): string {
  const L: string[] = [];
  L.push(`// ${TELEMETRY_DISCLAIMER}`);
  L.push(`// Telemetry contract v${contract.version} — generated TypeScript types.`);
  L.push("");
  L.push(unionType("PowerStatus", POWER_STATUS));
  L.push(unionType("ConnectivityStatus", CONNECTIVITY_STATUS));
  L.push(unionType("SensorStatus", SENSOR_STATUS));
  L.push(unionType("SoilMoistureStatus", SOIL_MOISTURE_STATUS));
  L.push(unionType("LightStatus", LIGHT_STATUS));
  L.push("");
  L.push('export type FreshnessState = "fresh" | "delayed" | "stale" | "offline" | "no_data";');
  L.push("");
  L.push("export interface TelemetryPayloadV1 {");
  for (const f of devicePayloadFields(contract)) {
    if (f.notes || f.unit) L.push(`  /** ${f.description}${f.unit ? ` (${f.unit})` : ""} */`);
    L.push(`  ${f.name}${f.required ? "" : "?"}: ${tsType(f)};`);
  }
  L.push("}");
  L.push("");
  L.push("export interface TelemetryIngestionResponse {");
  L.push("  status: number;                 // 202 accepted, 400/401/409/429/500");
  L.push('  ingestion_status: "accepted" | "rejected" | "partial";');
  L.push("  received_at: string;            // backend ISO timestamp");
  L.push("  validation_errors?: Record<string, string> | null;");
  L.push('  alert_evaluation_status: "evaluated" | "skipped" | "error";');
  L.push("}");
  L.push("");
  L.push("export interface DeviceFreshnessState {");
  L.push("  device_id: string;");
  L.push("  last_received_at: string | null;");
  L.push("  state: FreshnessState;");
  L.push("  minutes_since: number | null;");
  L.push("}");
  L.push("");
  return L.join("\n");
}

function zodBase(f: TelemetryField): string {
  switch (f.type) {
    case "string":
      return "z.string()";
    case "timestamp":
      return "z.string().datetime({ offset: true })";
    case "number":
      return "z.number()";
    case "integer":
      return "z.number().int()";
    case "boolean":
      return "z.boolean()";
    case "object":
      return "z.record(z.string(), z.unknown())";
    case "enum":
      return f.allowedValues ? `z.enum([${f.allowedValues.map((v) => `"${v}"`).join(", ")}])` : "z.string()";
  }
}

/** Generate the Zod schema + validation helpers. */
export function generateZodSchema(contract: TelemetryContract): string {
  const L: string[] = [];
  L.push('import { z } from "zod";');
  L.push("");
  L.push(`// ${TELEMETRY_DISCLAIMER}`);
  L.push(`// Telemetry payload v${contract.payloadVersion} Zod schema.`);
  L.push("");
  L.push("export const telemetryPayloadV1Schema = z.object({");
  for (const f of devicePayloadFields(contract)) {
    let expr = zodBase(f);
    if (f.nullable) expr += ".nullable()";
    if (!f.required) expr += ".optional()";
    L.push(`  ${f.name}: ${expr},`);
  }
  L.push("});");
  L.push("");
  L.push("export type TelemetryPayloadV1 = z.infer<typeof telemetryPayloadV1Schema>;");
  L.push("");
  L.push("/** Parse + validate an incoming payload. Returns typed data or errors. */");
  L.push("export function validateTelemetryPayload(input: unknown):");
  L.push("  | { ok: true; data: TelemetryPayloadV1 }");
  L.push("  | { ok: false; errors: Record<string, string> } {");
  L.push("  const result = telemetryPayloadV1Schema.safeParse(input);");
  L.push("  if (result.success) return { ok: true, data: result.data };");
  L.push("  const errors: Record<string, string> = {};");
  L.push("  for (const issue of result.error.issues) errors[issue.path.join('.')] = issue.message;");
  L.push("  return { ok: false, errors };");
  L.push("}");
  L.push("");
  return L.join("\n");
}

function openApiType(f: TelemetryField): string[] {
  const lines: string[] = [];
  let t = "string";
  if (f.type === "number") t = "number";
  else if (f.type === "integer") t = "integer";
  else if (f.type === "boolean") t = "boolean";
  else if (f.type === "object") t = "object";
  else if (f.type === "timestamp") t = "string";
  lines.push(`          type: ${t}`);
  if (f.type === "timestamp") lines.push("          format: date-time");
  if (f.type === "enum" && f.allowedValues) {
    lines.push("          enum: [" + f.allowedValues.map((v) => `"${v}"`).join(", ") + "]");
  }
  if (f.nullable) lines.push("          nullable: true");
  if (f.description) lines.push(`          description: "${f.description.replace(/"/g, "'")}"`);
  return lines;
}

/** Generate an OpenAPI 3.0 draft (YAML text). */
export function generateOpenApi(contract: TelemetryContract): string {
  const ep = contract.apiEndpointDraft;
  const required = devicePayloadFields(contract).filter((f) => f.required).map((f) => f.name);
  const L: string[] = [];
  L.push("openapi: 3.0.3");
  L.push("info:");
  L.push("  title: Bloomii Telemetry API (draft)");
  L.push(`  version: "${contract.version}"`);
  L.push(`  description: "${TELEMETRY_DISCLAIMER}"`);
  L.push("paths:");
  L.push(`  ${ep.path}:`);
  L.push("    post:");
  L.push("      summary: Ingest a device telemetry payload");
  L.push("      parameters:");
  L.push("        - name: device_id");
  L.push("          in: path");
  L.push("          required: true");
  L.push("          schema: { type: string }");
  L.push("      requestBody:");
  L.push("        required: true");
  L.push("        content:");
  L.push("          application/json:");
  L.push("            schema:");
  L.push("              $ref: '#/components/schemas/TelemetryPayloadV1'");
  L.push("      responses:");
  for (const r of ep.responses) {
    L.push(`        "${r.code}":`);
    L.push(`          description: "${r.meaning}"`);
  }
  L.push("components:");
  L.push("  schemas:");
  L.push("    TelemetryPayloadV1:");
  L.push("      type: object");
  L.push("      required: [" + required.join(", ") + "]");
  L.push("      properties:");
  for (const f of devicePayloadFields(contract)) {
    L.push(`        ${f.name}:`);
    for (const line of openApiType(f)) L.push(line);
  }
  L.push("");
  return L.join("\n");
}

/** Generate a PostgreSQL-style migration draft. */
export function generateSqlMigration(contract: TelemetryContract): string {
  void contract;
  return [
    `-- ${TELEMETRY_DISCLAIMER}`,
    "-- PostgreSQL telemetry migration draft. Keep the pilot simple; do not overbuild auth.",
    "",
    "CREATE TABLE IF NOT EXISTS devices (",
    "  device_id       TEXT PRIMARY KEY,",
    "  user_id         TEXT,",
    "  greenhouse_id   TEXT,",
    "  claimed_at      TIMESTAMPTZ,",
    "  firmware_version TEXT,",
    "  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()",
    ");",
    "CREATE INDEX IF NOT EXISTS idx_devices_user ON devices (user_id);",
    "CREATE INDEX IF NOT EXISTS idx_devices_greenhouse ON devices (greenhouse_id);",
    "",
    "CREATE TABLE IF NOT EXISTS device_telemetry (",
    "  id                BIGSERIAL PRIMARY KEY,",
    "  device_id         TEXT NOT NULL REFERENCES devices(device_id),",
    "  greenhouse_id     TEXT,",
    "  recorded_at       TIMESTAMPTZ NOT NULL,   -- device time (may drift)",
    "  received_at       TIMESTAMPTZ NOT NULL DEFAULT now(),  -- authoritative",
    "  payload_version   TEXT NOT NULL,",
    "  firmware_version  TEXT,",
    "  temperature_c     REAL,",
    "  humidity_percent  REAL,",
    "  soil_moisture_raw INTEGER,",
    "  soil_moisture_status TEXT,",
    "  light_level_raw   INTEGER,",
    "  light_status      TEXT,",
    "  power_status      TEXT,",
    "  connectivity_status TEXT,",
    "  signal_strength   INTEGER,",
    "  sensor_status     TEXT,",
    "  battery_percent   INTEGER,",
    "  raw_payload       JSONB",
    ");",
    "CREATE INDEX IF NOT EXISTS idx_telemetry_device_recorded ON device_telemetry (device_id, recorded_at DESC);",
    "CREATE INDEX IF NOT EXISTS idx_telemetry_greenhouse_recorded ON device_telemetry (greenhouse_id, recorded_at DESC);",
    "CREATE INDEX IF NOT EXISTS idx_telemetry_received ON device_telemetry (received_at DESC);",
    "",
    "CREATE TABLE IF NOT EXISTS latest_device_status (",
    "  device_id           TEXT PRIMARY KEY REFERENCES devices(device_id),",
    "  last_recorded_at    TIMESTAMPTZ,",
    "  last_received_at    TIMESTAMPTZ,",
    "  freshness_state     TEXT,   -- fresh | delayed | stale | offline | no_data",
    "  connectivity_status TEXT,",
    "  sensor_status       TEXT,",
    "  last_temperature_c  REAL,",
    "  last_humidity_percent REAL,",
    "  last_soil_status    TEXT,",
    "  updated_at          TIMESTAMPTZ NOT NULL DEFAULT now()",
    ");",
    "",
    "CREATE TABLE IF NOT EXISTS alert_events (",
    "  id             BIGSERIAL PRIMARY KEY,",
    "  device_id      TEXT NOT NULL REFERENCES devices(device_id),",
    "  greenhouse_id  TEXT,",
    "  alert_type     TEXT NOT NULL,   -- high_temp | soil_dry | device_offline | ...",
    "  severity       TEXT NOT NULL,",
    "  triggered_by   JSONB,",
    "  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),",
    "  resolved_at    TIMESTAMPTZ",
    ");",
    "CREATE INDEX IF NOT EXISTS idx_alert_device_created ON alert_events (device_id, created_at DESC);",
    "CREATE INDEX IF NOT EXISTS idx_alert_greenhouse_created ON alert_events (greenhouse_id, created_at DESC);",
    "",
  ].join("\n");
}
