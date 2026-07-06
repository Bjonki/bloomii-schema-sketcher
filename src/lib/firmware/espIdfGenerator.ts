import type { Project } from "@/types/schema";
import type { FirmwareConfig, GeneratedFile } from "./firmwareTypes";
import { FIRMWARE_DISCLAIMER } from "./firmwareTypes";
import { generateBringupChecklist } from "./firmwareChecklist";

/**
 * ESP-IDF scaffold generator (future / advanced option).
 *
 * v1 intentionally emits a minimal TODO scaffold only — the PlatformIO/Arduino
 * skeleton is the recommended path for fast prototype bring-up.
 */
export function generateEspIdfScaffold(project: Project, config: FirmwareConfig): GeneratedFile[] {
  const readme = [
    `# Bloomii ESP-IDF Scaffold (FUTURE) — ${config.deviceName} (rev ${project.revision})`,
    "",
    `> ${FIRMWARE_DISCLAIMER}`,
    "",
    "This is a **TODO scaffold only**. For v1 prototype bring-up, use the PlatformIO/Arduino",
    "skeleton instead (switch the framework in the Firmware page). This ESP-IDF path is a",
    "placeholder for a future, more advanced implementation.",
    "",
    "## Planned structure",
    "- `CMakeLists.txt` — project definition (TODO)",
    "- `sdkconfig.defaults` — Wi-Fi + ADC + I2C config (TODO)",
    "- `main/` — app_main, sensor drivers, Wi-Fi, telemetry (TODO)",
    "",
    "## Open TODOs",
    "- Choose IDF version + toolchain.",
    "- Port the telemetry contract + sensor drivers from the Arduino skeleton.",
    "- Implement ADC1 oneshot for the soil probe (Wi-Fi-safe).",
    "- Wi-Fi station reconnect + RSSI reporting.",
    "",
  ].join("\n");

  const cmake = [
    "# TODO: ESP-IDF project definition (placeholder)",
    "# cmake_minimum_required(VERSION 3.16)",
    "# include($ENV{IDF_PATH}/tools/cmake/project.cmake)",
    `# project(bloomii_firmware)`,
    "",
  ].join("\n");

  const mainC = [
    "// TODO: ESP-IDF app_main scaffold (placeholder — not implemented in v1).",
    `// ${FIRMWARE_DISCLAIMER}`,
    "#include <stdio.h>",
    "",
    "void app_main(void) {",
    "    // TODO: init NVS, Wi-Fi station, I2C, ADC1 oneshot, telemetry task.",
    `    printf("Bloomii ESP-IDF scaffold — firmware ${config.firmwareVersion} (TODO)\\n");`,
    "}",
    "",
  ].join("\n");

  const sdkconfig = [
    "# TODO: sdkconfig.defaults (placeholder)",
    "# CONFIG_ESP32_DEFAULT_CPU_FREQ_240=y",
    "# CONFIG_ESP_WIFI_... (station mode)",
    "# CONFIG_ADC_ONESHOT_... (soil ADC1)",
    "",
  ].join("\n");

  return [
    { path: "README.md", content: readme, language: "markdown" },
    { path: "CMakeLists.txt", content: cmake, language: "text" },
    { path: "sdkconfig.defaults", content: sdkconfig, language: "text" },
    { path: "main/main.c", content: mainC, language: "c" },
    { path: "main/CMakeLists.txt", content: '# TODO: idf_component_register(SRCS "main.c" INCLUDE_DIRS ".")\n', language: "text" },
    { path: "docs/bringup_checklist.md", content: generateBringupChecklist(project, config), language: "markdown" },
  ];
}
