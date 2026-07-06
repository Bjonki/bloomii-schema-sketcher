import type { Project } from "@/types/schema";
import type { FirmwareConfig, FirmwareValidationIssue } from "./firmwareTypes";
import { ADC2_PINS } from "./firmwareTypes";

/**
 * Firmware validation — pin, contract and readiness checks. Warnings only;
 * never blocks generation.
 */
export function validateFirmware(_project: Project, config: FirmwareConfig): FirmwareValidationIssue[] {
  const issues: FirmwareValidationIssue[] = [];
  const push = (id: string, severity: FirmwareValidationIssue["severity"], message: string, recommendation: string) => {
    issues.push({ id, severity, message, recommendation });
  };
  const p = config.pins;

  // Soil ADC pin
  if (p.soilAdc < 0) {
    push("no_soil_adc", "critical", "No pin assigned for the soil ADC.", "Assign an ADC1-capable pin (GPIO32–39) for the soil probe.");
  } else if (ADC2_PINS.includes(p.soilAdc)) {
    push("soil_on_adc2", "critical", `Soil ADC is on GPIO${p.soilAdc} (ADC2) — unusable with Wi-Fi active.`, "Move the soil ADC to an ADC1 pin (GPIO32–39).");
  }

  // I2C
  if (p.i2cSda < 0 || p.i2cScl < 0) {
    push("no_i2c", "warning", "I2C SDA/SCL pins are not both assigned.", "Assign I2C SDA + SCL pins for the sensors.");
  }

  // LED + button
  if (config.enabledFeatures.statusLed && p.statusLed < 0) {
    push("no_led", "warning", "No pin assigned for the status LED.", "Assign a GPIO for the status LED or disable the feature.");
  }
  if (config.enabledFeatures.button && p.pairButton < 0) {
    push("no_button", "warning", "No pin assigned for the pair/reset button.", "Assign a GPIO for the button or disable the feature.");
  }

  // Firmware version
  if (!config.firmwareVersion.trim()) {
    push("no_version", "warning", "No firmware version set.", "Set a semantic firmware version (e.g. 0.1.0).");
  }

  // Telemetry contract
  if (!config.enabledFeatures.rssiInTelemetry) {
    push("no_rssi", "info", "RSSI is not included in the telemetry payload.", "Include signal strength with every payload for connectivity debugging.");
  }
  if (!config.backendEndpoint.trim() && config.telemetryTransport !== "mock_serial") {
    push("no_backend", "warning", "No backend endpoint for the selected transport.", "Set BACKEND_URL or use mock_serial.");
  }

  // Sensor libraries unresolved
  if (/todo/i.test(config.sensors.tempHumidity.candidateLibrary) || /todo/i.test(config.sensors.light.candidateLibrary)) {
    push("libs_unresolved", "warning", "Exact sensor libraries are unresolved (TODO placeholders).", "Select the temp/RH + light sensor parts in Component Mapping, then pin the libraries.");
  }

  // Debug UART
  if (p.uartTx === undefined && p.uartRx === undefined) {
    push("no_debug_uart", "info", "No explicit debug UART pins.", "Confirm a serial/debug path is available for bring-up.");
  }

  // Board target
  if (/todo/i.test(config.boardTarget)) {
    push("board_todo", "warning", "ESP32 board target is still a placeholder.", "Select the exact ESP32 board.");
  }

  return issues;
}

/** True when the skeleton is coherent enough to hand to a firmware engineer. */
export function firmwareReady(project: Project, config: FirmwareConfig): boolean {
  return validateFirmware(project, config).every((i) => i.severity !== "critical");
}
