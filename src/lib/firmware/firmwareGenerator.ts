import type { Project } from "@/types/schema";
import type { FirmwareConfig, FirmwarePins, GeneratedFile } from "./firmwareTypes";
import { generatePlatformioProject } from "./platformioGenerator";
import { generateEspIdfScaffold } from "./espIdfGenerator";

export { generateBringupChecklist, BRINGUP_STEPS } from "./firmwareChecklist";

/** Extract a GPIO number from an MCU pin label, or -1 if not a plain GPIO. */
export function extractGpio(mcuPin: string): number {
  const m = mcuPin.match(/gpio\s*(\d+)/i) ?? mcuPin.match(/\b(\d{1,2})\b/);
  return m ? Number(m[1]) : -1;
}

function pinFor(project: Project, re: RegExp): number {
  const item = project.pinMap.find((p) => re.test(`${p.function} ${p.mcuPin} ${p.connectedToBlockId ?? ""}`));
  return item ? extractGpio(item.mcuPin) : -1;
}

/** Derive default firmware pins from the project pin map. */
export function derivePins(project: Project): FirmwarePins {
  const soil = pinFor(project, /soil|adc_soil/i);
  const battery = project.pinMap.find((p) => /battery|vbat/i.test(`${p.function} ${p.connectedToBlockId ?? ""}`));
  const probeSwitch = project.blocks.find((b) => b.id === "probe_power_switch" && b.status !== "excluded");
  return {
    i2cSda: pinFor(project, /\bsda\b/i) || 21,
    i2cScl: pinFor(project, /\bscl\b/i) || 22,
    soilAdc: soil >= 0 ? soil : 34,
    statusLed: pinFor(project, /led/i) || 25,
    pairButton: pinFor(project, /btn|button/i) || 26,
    uartTx: pinFor(project, /\btx\b/i) || 1,
    uartRx: pinFor(project, /\brx\b/i) || 3,
    probePower: probeSwitch ? -1 : undefined,
    batterySense: battery ? extractGpio(battery.mcuPin) : undefined,
  };
}

/** Build the default Bloomii firmware config from the project. */
export function buildDefaultFirmwareConfig(project: Project): FirmwareConfig {
  const hasProbeSwitch = project.blocks.some((b) => b.id === "probe_power_switch" && b.status !== "excluded");
  const hasBattery = project.blocks.some((b) => b.id === "battery_sense" && b.status !== "excluded");
  return {
    targetFramework: "platformio_arduino",
    boardTarget: "esp32dev", // TODO_SELECTED_ESP32_BOARD
    deviceName: project.productName || "Bloomii Greenhouse Device",
    firmwareVersion: "0.1.0",
    wifiMode: "hardcoded_dev",
    telemetryTransport: "mock_serial",
    backendEndpoint: "https://TODO-your-backend.example.com/api/telemetry",
    samplingIntervals: {
      tempHumidityMin: 5,
      humidityMin: 5,
      lightMin: 5,
      soilMin: 15,
      heartbeatMin: 15,
    },
    pins: derivePins(project),
    sensors: {
      tempHumidity: { enabled: true, candidateLibrary: "TODO_SHT3x_SHT4x_LIBRARY", i2cAddress: "0x44" },
      light: { enabled: project.blocks.some((b) => b.id === "light_sensor" && b.status !== "excluded"), candidateLibrary: "TODO_BH1750_OR_VEML7700_LIBRARY", i2cAddress: "0x23" },
      soil: { enabled: true, averagingSamples: 8, switchedProbePower: hasProbeSwitch },
      batterySense: hasBattery,
    },
    enabledFeatures: {
      statusLed: true,
      button: true,
      rssiInTelemetry: true,
      probePowerSwitch: hasProbeSwitch,
      batterySense: hasBattery,
    },
    loggingLevel: "info",
    otaEnabledFuture: false,
    localBufferingEnabled: false,
    watchdogEnabled: true,
    notes: "",
  };
}

/** Re-derive pins for the current project while keeping the rest of the config. */
export function reconcileFirmwareConfig(project: Project, existing: FirmwareConfig): FirmwareConfig {
  const defaults = buildDefaultFirmwareConfig(project);
  return { ...existing, deviceName: existing.deviceName || defaults.deviceName };
}

/** The generated firmware root folder name. */
export function firmwareFolderName(project: Project): string {
  const rev = (project.revision || "rev").normalize("NFKD").replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-+|-+$/g, "").toLowerCase();
  return `bloomii-firmware-rev-${rev}`;
}

/** Generate the full firmware project for the selected framework. */
export function generateFirmwareProject(project: Project, config: FirmwareConfig): GeneratedFile[] {
  if (config.targetFramework === "esp_idf_future") {
    return generateEspIdfScaffold(project, config);
  }
  return generatePlatformioProject(project, config);
}
