/**
 * Backend Telemetry Contract Generator — data model.
 *
 * Generates a clean backend/device telemetry contract for the Bloomii MVP that
 * aligns firmware, backend, app, alerting, recommendations, storage and pilot
 * data analysis.
 *
 * This is a contract DRAFT for engineering alignment — not a finished API.
 */

export const TELEMETRY_DISCLAIMER =
  "Telemetry contract DRAFT for aligning firmware, backend, app, alerting and storage. " +
  "Not a finished API — review with backend + firmware engineers before implementation. Keep the pilot simple.";

// ---------- enums ----------

export const POWER_STATUS = ["usb_powered", "battery_powered", "charging", "low_battery", "unknown"] as const;
export type PowerStatus = (typeof POWER_STATUS)[number];

export const CONNECTIVITY_STATUS = ["online", "connecting", "offline", "degraded", "unknown"] as const;
export type ConnectivityStatus = (typeof CONNECTIVITY_STATUS)[number];

export const SENSOR_STATUS = ["ok", "partial", "temp_humidity_error", "light_error", "soil_error", "multiple_errors", "unknown"] as const;
export type SensorStatus = (typeof SENSOR_STATUS)[number];

export const SOIL_MOISTURE_STATUS = ["wet", "good", "drying", "dry", "very_dry", "unknown"] as const;
export type SoilMoistureStatus = (typeof SOIL_MOISTURE_STATUS)[number];

export const LIGHT_STATUS = ["dark", "low", "moderate", "bright", "very_bright", "unknown"] as const;
export type LightStatus = (typeof LIGHT_STATUS)[number];

export const FRESHNESS_STATES = ["fresh", "delayed", "stale", "offline", "no_data"] as const;
export type FreshnessState = (typeof FRESHNESS_STATES)[number];

// ---------- fields ----------

export type TelemetryFieldType = "string" | "number" | "integer" | "boolean" | "enum" | "object" | "timestamp";
export type TelemetryFieldSource = "device" | "backend" | "derived";

export interface TelemetryField {
  name: string;
  type: TelemetryFieldType;
  required: boolean;
  unit?: string;
  source: TelemetryFieldSource;
  example: string | number | boolean | null;
  allowedValues?: string[];
  nullable: boolean;
  description: string;
  validation?: string;
  usedForAlerts: boolean;
  usedForRecommendations: boolean;
  storageIndexRecommended: boolean;
  notes?: string;
  /** True for optional/future fields not required in the MVP payload. */
  future?: boolean;
}

// ---------- supporting structures ----------

export interface DeviceIdentity {
  idField: string;
  tokenStrategy: string;
  claimModel: string;
  notes: string;
}

export interface FreshnessRule {
  state: FreshnessState;
  label: string;
  minMinutes: number | null;
  maxMinutes: number | null;
  description: string;
}

export interface AlertInput {
  id: string;
  name: string;
  description: string;
  fields: string[];
  severityHint: "info" | "warning" | "critical";
}

export interface StorageTable {
  name: string;
  purpose: string;
  keyFields: string[];
  indexes: string[];
}

export interface ApiResponseCode {
  code: number;
  meaning: string;
}

export interface ApiEndpointDraft {
  method: string;
  path: string;
  headers: string[];
  responses: ApiResponseCode[];
  backendFields: string[];
}

export interface ExamplePayload {
  name: string;
  description: string;
  payload: Record<string, unknown>;
}

export interface ContractValidationRule {
  id: string;
  field?: string;
  rule: string;
  message: string;
}

/** The complete telemetry contract. */
export interface TelemetryContract {
  id: string;
  version: string;
  projectId: string;
  payloadVersion: string;
  transportOptions: string[];
  deviceIdentity: DeviceIdentity;
  telemetryFields: TelemetryField[];
  statusFields: TelemetryField[];
  derivedFields: TelemetryField[];
  freshnessRules: FreshnessRule[];
  alertInputs: AlertInput[];
  storageRecommendation: StorageTable[];
  privacyNotes: string[];
  apiEndpointDraft: ApiEndpointDraft;
  examplePayloads: ExamplePayload[];
  validationRules: ContractValidationRule[];
  notes: string;
}

/** A telemetry-contract validation warning. */
export interface TelemetryValidationIssue {
  id: string;
  severity: "info" | "warning" | "critical";
  message: string;
  recommendation: string;
}

/** All device-sent fields (measurements + status), in payload order. */
export function devicePayloadFields(contract: TelemetryContract): TelemetryField[] {
  return [...contract.telemetryFields, ...contract.statusFields].filter((f) => f.source === "device");
}

/** All fields the device may send (including optional/future). */
export function allDeviceFields(contract: TelemetryContract): TelemetryField[] {
  return [...contract.telemetryFields, ...contract.statusFields];
}

export const ENUM_BY_FIELD: Record<string, readonly string[]> = {
  power_status: POWER_STATUS,
  connectivity_status: CONNECTIVITY_STATUS,
  sensor_status: SENSOR_STATUS,
  soil_moisture_status: SOIL_MOISTURE_STATUS,
  light_status: LIGHT_STATUS,
};

export const FRESHNESS_LABEL: Record<FreshnessState, string> = {
  fresh: "Fresh",
  delayed: "Delayed",
  stale: "Stale",
  offline: "Offline",
  no_data: "No data",
};
