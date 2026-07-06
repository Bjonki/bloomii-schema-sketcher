import { describe, it, expect } from "vitest";
import { createDefaultBloomiiProject } from "@/data/defaultProject";
import {
  buildDefaultTelemetryContract,
  exportBackendIngestionPseudocode,
  exportExamplePayloadJson,
  exportSchemaTs,
  exportTelemetryContractMarkdown,
  generateOpenApi,
  generateSqlMigration,
  generateTypeScriptTypes,
  generateZodSchema,
  validateTelemetryContract,
  telemetryContractReady,
} from "@/lib/telemetry";
import {
  generateTcAlertFields,
  generateTcComplete,
  generateTcFutureFields,
  generateTcMissingFields,
  generateTcStale,
  generateTcStoreFirst,
} from "@/lib/copilot/telemetryAdvisor";

const project = createDefaultBloomiiProject();
const contract = buildDefaultTelemetryContract(project);

describe("default telemetry contract", () => {
  it("includes the required device + status fields", () => {
    const names = [...contract.telemetryFields, ...contract.statusFields].map((f) => f.name);
    for (const n of ["device_id", "recorded_at", "payload_version", "firmware_version", "temperature_c", "humidity_percent", "soil_moisture_raw", "soil_moisture_status", "light_level_raw", "light_status", "power_status", "connectivity_status", "signal_strength", "sensor_status"]) {
      expect(names).toContain(n);
    }
  });
  it("has backend-derived received_at + freshness rules + storage tables", () => {
    expect(contract.derivedFields.some((f) => f.name === "received_at")).toBe(true);
    expect(contract.freshnessRules.map((r) => r.state)).toEqual(["fresh", "delayed", "stale", "offline", "no_data"]);
    expect(contract.storageRecommendation.map((t) => t.name)).toContain("device_telemetry");
  });
  it("marks optional fields as future", () => {
    const battery = contract.telemetryFields.find((f) => f.name === "battery_percent");
    expect(battery?.future).toBe(true);
    expect(battery?.required).toBe(false);
  });
});

describe("schema generators", () => {
  it("TS types include the payload + enums + response", () => {
    const ts = generateTypeScriptTypes(contract);
    expect(ts).toContain("export interface TelemetryPayloadV1");
    expect(ts).toContain("export type PowerStatus");
    expect(ts).toContain("export interface TelemetryIngestionResponse");
    expect(ts).toContain("export interface DeviceFreshnessState");
  });
  it("Zod schema + validation function", () => {
    const zod = generateZodSchema(contract);
    expect(zod).toContain("telemetryPayloadV1Schema");
    expect(zod).toContain("z.enum([");
    expect(zod).toContain("validateTelemetryPayload");
  });
  it("combined schema.ts merges types + zod", () => {
    const s = exportSchemaTs(contract);
    expect(s).toContain("TelemetryPayloadV1");
    expect(s).toContain('import { z } from "zod"');
  });
  it("OpenAPI has the POST endpoint + schema + responses", () => {
    const api = generateOpenApi(contract);
    expect(api).toContain("openapi: 3.0.3");
    expect(api).toContain("/v1/devices/{device_id}/telemetry");
    expect(api).toContain("TelemetryPayloadV1");
    expect(api).toMatch(/"202":/);
  });
  it("SQL migration has the four tables + indexes (no typos)", () => {
    const sql = generateSqlMigration(contract);
    for (const t of ["devices", "device_telemetry", "latest_device_status", "alert_events"]) {
      expect(sql).toContain(`CREATE TABLE IF NOT EXISTS ${t}`);
    }
    expect(sql).toContain("idx_telemetry_device_recorded");
    expect(sql).toContain("BIGSERIAL");
    expect(sql).not.toContain("BIGGSERIAL");
  });
});

describe("markdown + json + pseudocode", () => {
  it("contract markdown has the key sections", () => {
    const md = exportTelemetryContractMarkdown(contract);
    for (const h of ["# Bloomii Telemetry Contract", "## Telemetry fields", "## API endpoint", "## Freshness rules", "## Alert inputs", "## Storage recommendation", "## Example payload"]) {
      expect(md).toContain(h);
    }
  });
  it("example payload JSON parses and matches the contract example", () => {
    const parsed = JSON.parse(exportExamplePayloadJson(contract));
    expect(parsed.device_id).toBe("bloomii-dev-001");
    expect(parsed.soil_moisture_status).toBe("drying");
  });
  it("ingestion pseudocode covers the ingest steps", () => {
    const p = exportBackendIngestionPseudocode(contract);
    expect(p).toMatch(/authenticateDevice/);
    expect(p).toMatch(/validateTelemetryPayload/);
    expect(p).toMatch(/202/);
    expect(p).toMatch(/evaluateFreshness/);
  });
});

describe("validation", () => {
  it("default contract is ready (no critical gaps)", () => {
    expect(telemetryContractReady(project, contract)).toBe(true);
  });
  it("flags a missing received_at as critical", () => {
    const broken = { ...contract, derivedFields: contract.derivedFields.filter((f) => f.name !== "received_at") };
    const issues = validateTelemetryContract(project, broken);
    expect(issues.find((i) => i.id === "no_received_at")?.severity).toBe("critical");
  });
  it("flags soil status present without raw", () => {
    const broken = { ...contract, telemetryFields: contract.telemetryFields.filter((f) => f.name !== "soil_moisture_raw") };
    expect(validateTelemetryContract(project, broken).some((i) => i.id === "soil_status_no_raw")).toBe(true);
  });
});

describe("copilot telemetry advisor", () => {
  it("answers all six telemetry questions", () => {
    expect(generateTcComplete(project, contract).content).toMatch(/completeness/i);
    expect(generateTcMissingFields(project, contract).content).toMatch(/missing/i);
    expect(generateTcStoreFirst(project, contract).content).toMatch(/store first/i);
    expect(generateTcAlertFields(project, contract).content).toMatch(/alerts/i);
    expect(generateTcFutureFields(project, contract).content).toMatch(/future/i);
    expect(generateTcStale(project, contract).content).toMatch(/received_at/i);
  });
});
