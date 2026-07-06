import type { Project } from "@/types/schema";
import type {
  AlertInput,
  ApiEndpointDraft,
  ContractValidationRule,
  DeviceIdentity,
  ExamplePayload,
  FreshnessRule,
  StorageTable,
  TelemetryContract,
  TelemetryField,
} from "./telemetryTypes";
import {
  CONNECTIVITY_STATUS,
  LIGHT_STATUS,
  POWER_STATUS,
  SENSOR_STATUS,
  SOIL_MOISTURE_STATUS,
} from "./telemetryTypes";

/**
 * Default Bloomii telemetry contract. Candidate draft aligned to the firmware
 * skeleton payload (contract v1.0) — review before implementation.
 */

function field(name: string, partial: Partial<TelemetryField> & Pick<TelemetryField, "type" | "example">): TelemetryField {
  return {
    name,
    type: partial.type,
    required: partial.required ?? false,
    unit: partial.unit,
    source: partial.source ?? "device",
    example: partial.example,
    allowedValues: partial.allowedValues,
    nullable: partial.nullable ?? false,
    description: partial.description ?? "",
    validation: partial.validation,
    usedForAlerts: partial.usedForAlerts ?? false,
    usedForRecommendations: partial.usedForRecommendations ?? false,
    storageIndexRecommended: partial.storageIndexRecommended ?? false,
    notes: partial.notes,
    future: partial.future,
  };
}

function telemetryFields(): TelemetryField[] {
  return [
    field("device_id", { type: "string", required: true, source: "device", example: "bloomii-dev-001", description: "Stable device identifier.", validation: "non-empty; matches claimed device", storageIndexRecommended: true }),
    field("recorded_at", { type: "timestamp", required: true, source: "device", example: "2026-07-04T10:15:00Z", description: "Device reading time (ISO 8601). May drift; backend also stamps received_at.", validation: "ISO 8601; within a sane clock window", storageIndexRecommended: true }),
    field("payload_version", { type: "string", required: true, source: "device", example: "1.0", description: "Telemetry contract version.", validation: "known version" }),
    field("firmware_version", { type: "string", required: true, source: "device", example: "0.1.0", description: "Reporting firmware version.", usedForRecommendations: true }),
    field("temperature_c", { type: "number", required: true, unit: "°C", source: "device", example: 28.4, nullable: true, description: "Air temperature.", validation: "-40..85 plausible", usedForAlerts: true, usedForRecommendations: true }),
    field("humidity_percent", { type: "number", required: true, unit: "%RH", source: "device", example: 76.0, nullable: true, description: "Relative humidity.", validation: "0..100", usedForAlerts: true, usedForRecommendations: true }),
    field("soil_moisture_raw", { type: "integer", required: true, source: "device", example: 621, nullable: true, description: "Raw/averaged soil ADC value.", validation: "0..4095", usedForRecommendations: true }),
    field("light_level_raw", { type: "integer", required: true, source: "device", example: 845, nullable: true, description: "Raw light sensor value (context, not PAR).", usedForRecommendations: true }),
    field("signal_strength", { type: "integer", required: true, unit: "dBm", source: "device", example: -62, nullable: true, description: "Wi-Fi RSSI at report time.", usedForAlerts: true }),
    // Optional / future
    field("battery_percent", { type: "integer", required: false, unit: "%", source: "device", example: null, nullable: true, description: "Battery charge (null when USB-powered).", future: true, usedForAlerts: true }),
    field("battery_voltage", { type: "number", required: false, unit: "V", source: "device", example: null, nullable: true, description: "Battery voltage.", future: true }),
    field("reset_reason", { type: "string", required: false, source: "device", example: null, nullable: true, description: "Last reset cause.", future: true }),
    field("uptime_seconds", { type: "integer", required: false, unit: "s", source: "device", example: null, nullable: true, description: "Seconds since boot.", future: true }),
    field("free_heap", { type: "integer", required: false, unit: "bytes", source: "device", example: null, nullable: true, description: "Free heap (health).", future: true }),
    field("boot_count", { type: "integer", required: false, source: "device", example: null, nullable: true, description: "Boot counter.", future: true }),
    field("probe_connected", { type: "boolean", required: false, source: "device", example: null, nullable: true, description: "Soil probe presence detect.", future: true }),
    field("error_codes", { type: "object", required: false, source: "device", example: null, nullable: true, description: "Structured error codes.", future: true }),
    field("local_sequence_number", { type: "integer", required: false, source: "device", example: null, nullable: true, description: "Monotonic sequence for de-dup/ordering.", future: true }),
  ];
}

function statusFields(): TelemetryField[] {
  return [
    field("power_status", { type: "enum", required: true, source: "device", example: "usb_powered", allowedValues: [...POWER_STATUS], nullable: false, description: "Power source state.", usedForAlerts: true }),
    field("connectivity_status", { type: "enum", required: true, source: "device", example: "online", allowedValues: [...CONNECTIVITY_STATUS], nullable: false, description: "Device-reported connectivity.", usedForAlerts: true }),
    field("sensor_status", { type: "enum", required: true, source: "device", example: "ok", allowedValues: [...SENSOR_STATUS], nullable: false, description: "Aggregate sensor health.", usedForAlerts: true }),
    field("soil_moisture_status", { type: "enum", required: true, source: "device", example: "drying", allowedValues: [...SOIL_MOISTURE_STATUS], nullable: true, description: "Soil moisture category (present readings as categories, not %).", usedForAlerts: true, usedForRecommendations: true }),
    field("light_status", { type: "enum", required: true, source: "device", example: "bright", allowedValues: [...LIGHT_STATUS], nullable: true, description: "Light category (context only).", usedForRecommendations: true }),
  ];
}

function derivedFields(): TelemetryField[] {
  return [
    field("received_at", { type: "timestamp", required: true, source: "backend", example: "2026-07-04T10:15:03Z", description: "Backend ingestion time (authoritative for freshness).", storageIndexRecommended: true }),
    field("user_id", { type: "string", required: false, source: "backend", example: "user_123", nullable: true, description: "Owner association (from device claim)." }),
    field("greenhouse_id", { type: "string", required: false, source: "backend", example: "gh_45", nullable: true, description: "Greenhouse association.", storageIndexRecommended: true }),
    field("ingestion_status", { type: "enum", required: true, source: "backend", example: "accepted", allowedValues: ["accepted", "rejected", "partial"], description: "Ingestion outcome." }),
    field("validation_errors", { type: "object", required: false, source: "backend", example: null, nullable: true, description: "Per-field validation errors, if any." }),
    field("alert_evaluation_status", { type: "enum", required: true, source: "backend", example: "evaluated", allowedValues: ["evaluated", "skipped", "error"], description: "Whether alert rules ran for this payload." }),
  ];
}

function freshnessRules(): FreshnessRule[] {
  return [
    { state: "fresh", label: "Fresh", minMinutes: 0, maxMinutes: 30, description: "Latest successful reading < 30 minutes old." },
    { state: "delayed", label: "Delayed", minMinutes: 30, maxMinutes: 90, description: "30–90 minutes old." },
    { state: "stale", label: "Stale", minMinutes: 90, maxMinutes: 180, description: "90–180 minutes old." },
    { state: "offline", label: "Offline", minMinutes: 180, maxMinutes: null, description: "> 180 minutes old — treat the device as offline." },
    { state: "no_data", label: "No data", minMinutes: null, maxMinutes: null, description: "No successful reading yet." },
  ];
}

function alertInputs(): AlertInput[] {
  return [
    { id: "high_temp", name: "High temperature", description: "Temperature above the plant/greenhouse threshold.", fields: ["temperature_c", "recorded_at"], severityHint: "warning" },
    { id: "low_temp", name: "Low temperature", description: "Temperature below threshold (cold risk).", fields: ["temperature_c"], severityHint: "warning" },
    { id: "high_humidity", name: "Sustained high humidity", description: "Humidity high for a sustained window (disease risk).", fields: ["humidity_percent", "recorded_at"], severityHint: "warning" },
    { id: "soil_dry", name: "Soil dry", description: "Soil moisture category dry/very_dry.", fields: ["soil_moisture_status", "soil_moisture_raw"], severityHint: "warning" },
    { id: "light_context", name: "Light low / contextual", description: "Low light context (informational).", fields: ["light_status"], severityHint: "info" },
    { id: "device_offline", name: "Device offline", description: "No fresh telemetry within the offline threshold.", fields: ["received_at", "connectivity_status"], severityHint: "critical" },
    { id: "sensor_error", name: "Sensor error", description: "A sensor is reporting an error.", fields: ["sensor_status"], severityHint: "warning" },
    { id: "power_issue", name: "Power / battery issue", description: "Low battery or power problem (future).", fields: ["power_status", "battery_percent"], severityHint: "warning" },
  ];
}

function storage(): StorageTable[] {
  return [
    { name: "devices", purpose: "Registered devices + claim/ownership.", keyFields: ["device_id", "user_id", "greenhouse_id"], indexes: ["device_id (pk)", "user_id", "greenhouse_id"] },
    { name: "device_telemetry", purpose: "Append-only telemetry readings.", keyFields: ["device_id", "recorded_at", "received_at"], indexes: ["device_id, recorded_at", "greenhouse_id, recorded_at", "received_at"] },
    { name: "device_status", purpose: "Latest status per device (freshness/connectivity).", keyFields: ["device_id"], indexes: ["device_id (pk)"] },
    { name: "greenhouses", purpose: "Greenhouse grouping + location.", keyFields: ["greenhouse_id", "user_id"], indexes: ["greenhouse_id (pk)", "user_id"] },
    { name: "plant_profiles", purpose: "Plant thresholds driving alerts/recommendations.", keyFields: ["plant_profile_id", "greenhouse_id"], indexes: ["plant_profile_id (pk)", "greenhouse_id"] },
    { name: "alert_events", purpose: "Fired alerts.", keyFields: ["alert_event_id", "device_id"], indexes: ["device_id, created_at", "greenhouse_id, created_at"] },
    { name: "recommendation_events", purpose: "Generated recommendations.", keyFields: ["recommendation_event_id", "device_id"], indexes: ["device_id, created_at"] },
    { name: "device_errors", purpose: "Ingestion + device error log.", keyFields: ["device_error_id", "device_id"], indexes: ["device_id, created_at"] },
  ];
}

function apiEndpoint(): ApiEndpointDraft {
  return {
    method: "POST",
    path: "/v1/devices/{device_id}/telemetry",
    headers: ["Authorization: Bearer <device_token> (or signed device token — future)", "Content-Type: application/json"],
    responses: [
      { code: 202, meaning: "Accepted (queued for processing)" },
      { code: 400, meaning: "Invalid payload" },
      { code: 401, meaning: "Unauthorized" },
      { code: 409, meaning: "Device not claimed / identity issue" },
      { code: 429, meaning: "Rate limited" },
      { code: 500, meaning: "Backend error" },
    ],
    backendFields: ["received_at", "user_id", "greenhouse_id", "ingestion_status", "validation_errors", "alert_evaluation_status"],
  };
}

function identity(): DeviceIdentity {
  return {
    idField: "device_id",
    tokenStrategy: "Bearer device token for the pilot; move to signed device tokens later.",
    claimModel: "Device is claimed by a user and associated to a greenhouse before telemetry is accepted.",
    notes: "Reject telemetry for unclaimed devices with 409.",
  };
}

function examplePayloads(): ExamplePayload[] {
  return [
    {
      name: "nominal_usb",
      description: "Nominal USB-powered reading.",
      payload: {
        device_id: "bloomii-dev-001",
        recorded_at: "2026-07-04T10:15:00Z",
        payload_version: "1.0",
        firmware_version: "0.1.0",
        temperature_c: 28.4,
        humidity_percent: 76.0,
        soil_moisture_raw: 621,
        soil_moisture_status: "drying",
        light_level_raw: 845,
        light_status: "bright",
        power_status: "usb_powered",
        battery_percent: null,
        connectivity_status: "online",
        signal_strength: -62,
        sensor_status: "ok",
      },
    },
    {
      name: "soil_error",
      description: "Soil sensor error with a null soil reading.",
      payload: {
        device_id: "bloomii-dev-001",
        recorded_at: "2026-07-04T10:45:00Z",
        payload_version: "1.0",
        firmware_version: "0.1.0",
        temperature_c: 27.9,
        humidity_percent: 74.0,
        soil_moisture_raw: null,
        soil_moisture_status: "unknown",
        light_level_raw: 512,
        light_status: "moderate",
        power_status: "usb_powered",
        battery_percent: null,
        connectivity_status: "online",
        signal_strength: -70,
        sensor_status: "soil_error",
      },
    },
  ];
}

function validationRules(): ContractValidationRule[] {
  return [
    { id: "vr_device_id", field: "device_id", rule: "required, non-empty, matches claimed device", message: "Reject with 409 if the device is not claimed." },
    { id: "vr_payload_version", field: "payload_version", rule: "required, known version", message: "Reject unknown payload versions with 400." },
    { id: "vr_ranges", rule: "temperature_c -40..85, humidity 0..100, soil 0..4095", message: "Out-of-range values → flag in validation_errors, still store." },
    { id: "vr_enums", rule: "status enums must match allowed values", message: "Unknown enum → coerce to 'unknown' + record a validation error." },
    { id: "vr_timestamps", rule: "recorded_at ISO 8601; received_at set by backend", message: "Never trust recorded_at for freshness — use received_at." },
  ];
}

/** Build the default Bloomii telemetry contract from a project. */
export function buildDefaultTelemetryContract(project: Project): TelemetryContract {
  return {
    id: "bloomii-telemetry-v1",
    version: "1.0",
    projectId: project.id,
    payloadVersion: "1.0",
    transportOptions: ["http (primary)", "mqtt (future)", "mock_serial (bench)"],
    deviceIdentity: identity(),
    telemetryFields: telemetryFields(),
    statusFields: statusFields(),
    derivedFields: derivedFields(),
    freshnessRules: freshnessRules(),
    alertInputs: alertInputs(),
    storageRecommendation: storage(),
    privacyNotes: [
      "Telemetry is environmental, not personal — but device/greenhouse associations are user data.",
      "Store the minimum needed for the pilot; document retention.",
      "Protect device tokens; never log secrets.",
    ],
    apiEndpointDraft: apiEndpoint(),
    examplePayloads: examplePayloads(),
    validationRules: validationRules(),
    notes: "",
  };
}
