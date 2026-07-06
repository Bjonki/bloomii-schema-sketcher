import type { Project } from "@/types/schema";
import type { FirmwareConfig } from "./firmwareTypes";
import { TELEMETRY_PAYLOAD_VERSION } from "./firmwareTypes";

/** The 17 bring-up steps, framework-agnostic. */
export const BRINGUP_STEPS: string[] = [
  "Inspect PCB for shorts (visual + multimeter continuity on 5V/3V3/GND).",
  "Verify the 3.3V rail is present and stable before connecting the module.",
  "Connect the serial / debug UART.",
  "Flash the firmware skeleton.",
  "Confirm the boot log prints on serial at 115200.",
  "Scan the I2C bus and confirm the sensor addresses respond.",
  "Read the temp/RH sensor and sanity-check the value.",
  "Read the light sensor and sanity-check the value.",
  "Read the soil ADC with the probe open/disconnected (expect an extreme/rail value).",
  "Read the soil probe in dry then wet states; confirm the raw value moves sensibly.",
  "Test Wi-Fi connect with dev credentials.",
  "Confirm RSSI is reported.",
  "Print the telemetry JSON on serial and check every field.",
  "Confirm the status LED states (booting/connecting/online/sending/error).",
  "Test the button (short press + long-press placeholder).",
  "Run a 24h continuous soak test on the bench.",
  "Run a real greenhouse test (range, humidity, temperature bias, soil variation).",
];

/** The bring-up checklist as Markdown. */
export function generateBringupChecklist(project: Project, config: FirmwareConfig): string {
  const L: string[] = [];
  L.push(`# Bloomii Bring-up Checklist — ${config.deviceName} (${project.revision})`, "");
  L.push("> Firmware skeleton bring-up order. Work top to bottom; do not skip the power checks.", "");
  BRINGUP_STEPS.forEach((s, i) => L.push(`${i + 1}. [ ] ${s}`));
  L.push("");
  L.push(`_Payload contract v${TELEMETRY_PAYLOAD_VERSION}. Firmware skeleton — not production-ready._`, "");
  return L.join("\n");
}
