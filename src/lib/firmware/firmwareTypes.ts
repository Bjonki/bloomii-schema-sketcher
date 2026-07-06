/**
 * Firmware Skeleton Generator — data model.
 *
 * Generates a starter firmware project for the Bloomii MVP greenhouse device
 * from the current hardware architecture, pin map and telemetry contract.
 *
 * The generated firmware is NOT guaranteed production-ready. It is a starting
 * scaffold for firmware engineers and prototype bring-up.
 */

export const FIRMWARE_DISCLAIMER =
  "Generated firmware SKELETON — not production-ready. A starting scaffold for firmware engineers and prototype bring-up. " +
  "Sensor libraries, pin choices and secrets are placeholders/TODOs. Never commit real Wi-Fi or backend secrets.";

export type FirmwareFramework = "platformio_arduino" | "esp_idf_future";
export type WifiMode = "hardcoded_dev" | "captive_portal_future" | "ble_provisioning_future";
export type TelemetryTransport = "http" | "mqtt" | "mock_serial";
export type LoggingLevel = "error" | "warn" | "info" | "debug" | "verbose";

/** Sampling intervals in minutes. */
export interface SamplingIntervals {
  tempHumidityMin: number;
  humidityMin: number;
  lightMin: number;
  soilMin: number;
  heartbeatMin: number;
}

/** ESP32 pin assignments. -1 means unassigned; undefined means the optional feature is off. */
export interface FirmwarePins {
  i2cSda: number;
  i2cScl: number;
  soilAdc: number;
  statusLed: number;
  pairButton: number;
  uartTx?: number;
  uartRx?: number;
  probePower?: number;
  batterySense?: number;
}

export interface FirmwareSensorTempHumidity {
  enabled: boolean;
  candidateLibrary: string;
  i2cAddress: string;
}
export interface FirmwareSensorLight {
  enabled: boolean;
  candidateLibrary: string;
  i2cAddress: string;
}
export interface FirmwareSensorSoil {
  enabled: boolean;
  averagingSamples: number;
  switchedProbePower: boolean;
}

export interface FirmwareSensors {
  tempHumidity: FirmwareSensorTempHumidity;
  light: FirmwareSensorLight;
  soil: FirmwareSensorSoil;
  batterySense: boolean;
}

/** Feature flags baked into the skeleton. */
export interface FirmwareFeatures {
  statusLed: boolean;
  button: boolean;
  rssiInTelemetry: boolean;
  probePowerSwitch: boolean;
  batterySense: boolean;
}

/** The firmware generation configuration. */
export interface FirmwareConfig {
  targetFramework: FirmwareFramework;
  boardTarget: string;
  deviceName: string;
  firmwareVersion: string;
  wifiMode: WifiMode;
  telemetryTransport: TelemetryTransport;
  backendEndpoint: string;
  samplingIntervals: SamplingIntervals;
  pins: FirmwarePins;
  sensors: FirmwareSensors;
  enabledFeatures: FirmwareFeatures;
  loggingLevel: LoggingLevel;
  otaEnabledFuture: boolean;
  localBufferingEnabled: boolean;
  watchdogEnabled: boolean;
  notes: string;
}

/** A single generated firmware file. */
export interface GeneratedFile {
  path: string;
  content: string;
  language: "cpp" | "c" | "ini" | "markdown" | "header" | "text";
}

/** A firmware validation warning. */
export interface FirmwareValidationIssue {
  id: string;
  severity: "info" | "warning" | "critical";
  message: string;
  recommendation: string;
}

/** ESP32 GPIOs that are ADC2 (unusable for analog reads while Wi-Fi is active). */
export const ADC2_PINS = [0, 2, 4, 12, 13, 14, 15, 25, 26, 27];

export const FRAMEWORK_LABEL: Record<FirmwareFramework, string> = {
  platformio_arduino: "PlatformIO / Arduino (prototype)",
  esp_idf_future: "ESP-IDF (future / advanced)",
};

export const WIFI_MODE_LABEL: Record<WifiMode, string> = {
  hardcoded_dev: "Hardcoded dev credentials",
  captive_portal_future: "Captive portal (future)",
  ble_provisioning_future: "BLE provisioning (future)",
};

export const TRANSPORT_LABEL: Record<TelemetryTransport, string> = {
  http: "HTTP POST",
  mqtt: "MQTT",
  mock_serial: "Mock serial (print only)",
};

/** Canonical Bloomii telemetry payload example (contract v1.0). */
export const TELEMETRY_EXAMPLE = {
  device_id: "bloomii-dev-001",
  recorded_at: "device_time_or_backend_time",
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
  firmware_version: "0.1.0",
  sensor_status: "ok",
  payload_version: "1.0",
} as const;

/** Ordered telemetry field names used by the contract + validation. */
export const TELEMETRY_FIELDS = Object.keys(TELEMETRY_EXAMPLE);

export const TELEMETRY_PAYLOAD_VERSION = "1.0";
