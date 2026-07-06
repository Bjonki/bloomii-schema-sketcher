import type { Project } from "@/types/schema";
import type { CopilotResponse } from "./copilotTypes";
import { bullets, numbered } from "./templates";
import type { FirmwareConfig } from "@/lib/firmware";
import { ADC2_PINS, BRINGUP_STEPS, buildDefaultFirmwareConfig, validateFirmware } from "@/lib/firmware";

const LINE = "---\n_Copilot is a deterministic reviewer. The firmware skeleton is a bring-up scaffold, not production-ready._";

function resolve(project: Project, config?: FirmwareConfig): FirmwareConfig {
  return config ?? buildDefaultFirmwareConfig(project);
}

/** "Is the firmware skeleton ready?" */
export function generateFwReady(project: Project, config?: FirmwareConfig): CopilotResponse {
  const cfg = resolve(project, config);
  const issues = validateFirmware(project, cfg);
  const critical = issues.filter((i) => i.severity === "critical");
  const warn = issues.filter((i) => i.severity === "warning");
  const content = [
    "## Firmware skeleton readiness",
    "",
    critical.length === 0
      ? "No critical blockers — the skeleton can be handed to a firmware engineer for bring-up."
      : `**${critical.length} critical blocker(s)** must be fixed first:`,
    critical.length ? bullets(critical.map((i) => `${i.message} ${i.recommendation}`)) : "",
    "",
    warn.length ? `Warnings to resolve during bring-up: ${warn.length}.` : "No warnings.",
    "",
    "Remember: this is a scaffold with TODOs (sensor drivers, transport, calibration) — not production-ready.",
    "",
    LINE,
  ].join("\n");
  return { intent: "fw_ready", content, relatedBlockIds: [], relatedNetIds: [], actions: [] };
}

/** "What pin risks exist?" */
export function generateFwPinRisks(project: Project, config?: FirmwareConfig): CopilotResponse {
  const cfg = resolve(project, config);
  const p = cfg.pins;
  const risks: string[] = [];
  if (p.soilAdc < 0) risks.push("Soil ADC has no pin assigned.");
  else if (ADC2_PINS.includes(p.soilAdc)) risks.push(`Soil ADC is on GPIO${p.soilAdc} (ADC2) — fails while Wi-Fi is active. Move to ADC1 (GPIO32–39).`);
  else risks.push(`Soil ADC on GPIO${p.soilAdc} — confirm it is ADC1-capable on the selected module.`);
  if (p.i2cSda < 0 || p.i2cScl < 0) risks.push("I2C SDA/SCL not both assigned.");
  risks.push("Verify strapping pins (GPIO0/2/12/15) are not misused for LED/button.");
  const content = ["## Firmware pin risks", "", bullets(risks), "", LINE].join("\n");
  return { intent: "fw_pin_risks", content, relatedBlockIds: ["esp32"], relatedNetIds: [], actions: [] };
}

/** "What should the firmware engineer verify?" */
export function generateFwVerify(project: Project, config?: FirmwareConfig): CopilotResponse {
  const cfg = resolve(project, config);
  const issues = validateFirmware(project, cfg);
  const content = [
    "## What the firmware engineer should verify",
    "",
    bullets([
      "Exact ESP32 board + pinout + strapping pins.",
      "Soil ADC is ADC1-capable and reads sensibly open vs wet.",
      "Sensor drivers + I2C addresses for the chosen parts.",
      "Wi-Fi reconnect behaviour and RSSI reporting.",
      "Telemetry JSON matches the backend contract (payload v1.0).",
      "Calibrate soil + light category thresholds.",
    ]),
    "",
    issues.length ? `Open validation items: ${issues.map((i) => i.id).join(", ")}.` : "No open validation items.",
    "",
    LINE,
  ].join("\n");
  return { intent: "fw_verify", content, relatedBlockIds: [], relatedNetIds: [], actions: [] };
}

/** "What sensor libraries need selection?" */
export function generateFwLibraries(project: Project, config?: FirmwareConfig): CopilotResponse {
  const cfg = resolve(project, config);
  const items: string[] = [];
  if (/todo/i.test(cfg.sensors.tempHumidity.candidateLibrary)) items.push(`Temp/RH: ${cfg.sensors.tempHumidity.candidateLibrary} — pick the SHT3x/SHT4x driver.`);
  if (/todo/i.test(cfg.sensors.light.candidateLibrary)) items.push(`Light: ${cfg.sensors.light.candidateLibrary} — pick BH1750 or VEML7700.`);
  if (cfg.telemetryTransport !== "mock_serial") items.push("Telemetry: ArduinoJson (or equivalent) for robust JSON.");
  const content = [
    "## Sensor libraries to select",
    "",
    items.length === 0 ? "All libraries are pinned." : bullets(items),
    "",
    "Resolve the exact parts in Component Mapping first, then pin the matching Arduino libraries.",
    "",
    LINE,
  ].join("\n");
  return { intent: "fw_libraries", content, relatedBlockIds: ["temp_humidity", "light_sensor"], relatedNetIds: [], actions: [] };
}

/** "What telemetry fields are missing / unpopulated?" */
export function generateFwTelemetryMissing(project: Project, config?: FirmwareConfig): CopilotResponse {
  const cfg = resolve(project, config);
  const gaps: string[] = [];
  if (!cfg.enabledFeatures.rssiInTelemetry) gaps.push("signal_strength (RSSI) is disabled — enable it.");
  gaps.push("recorded_at is a placeholder — set device or backend time.");
  if (!cfg.sensors.batterySense) gaps.push("battery_percent stays null (USB-powered) — expected for MVP.");
  if (!cfg.backendEndpoint.trim() && cfg.telemetryTransport !== "mock_serial") gaps.push("No backend endpoint for the selected transport.");
  const content = [
    "## Telemetry contract gaps",
    "",
    bullets(gaps),
    "",
    "The struct includes every contract field; these are the values that still need real sources.",
    "",
    LINE,
  ].join("\n");
  return { intent: "fw_telemetry_missing", content, relatedBlockIds: [], relatedNetIds: [], actions: [] };
}

/** "What bring-up order should we follow?" */
export function generateFwBringup(project: Project, config?: FirmwareConfig): CopilotResponse {
  void config;
  void project;
  const content = ["## Bring-up order", "", numbered(BRINGUP_STEPS), "", LINE].join("\n");
  return { intent: "fw_bringup", content, relatedBlockIds: [], relatedNetIds: [], actions: [] };
}
