import type { Project } from "@/types/schema";
import type { FirmwareConfig, GeneratedFile } from "./firmwareTypes";
import {
  ADC2_PINS,
  FIRMWARE_DISCLAIMER,
  TELEMETRY_EXAMPLE,
  TELEMETRY_PAYLOAD_VERSION,
} from "./firmwareTypes";
import { generateBringupChecklist } from "./firmwareChecklist";
import { buildDefaultTelemetryContract, exportTelemetryContractBrief } from "@/lib/telemetry";
import { buildDefaultTestPlan, exportTestPlanBrief } from "@/lib/testing";

/**
 * PlatformIO / Arduino firmware skeleton generator.
 *
 * Produces a compileable-shaped starter project full of TODOs. Sensor libraries
 * and secrets are placeholders — nothing here is production-ready.
 */

function header(title: string): string {
  return [
    "// ---------------------------------------------------------------------------",
    `// ${title}`,
    "// Bloomii firmware SKELETON — not production-ready. Placeholders + TODOs.",
    "// ---------------------------------------------------------------------------",
    "",
  ].join("\n");
}

function pinComment(soilAdc: number): string {
  const adc2 = ADC2_PINS.includes(soilAdc);
  return adc2
    ? `// WARNING: GPIO${soilAdc} is an ADC2 pin — UNUSABLE for analog reads while Wi-Fi is active. Move soil to ADC1 (GPIO32-39).`
    : `// Soil ADC on GPIO${soilAdc} (ADC1). Confirm ADC1-capable on the selected module.`;
}

function readme(project: Project, config: FirmwareConfig): string {
  const p = config.pins;
  return [
    `# Bloomii Firmware Skeleton — ${config.deviceName} (rev ${project.revision})`,
    "",
    `> ${FIRMWARE_DISCLAIMER}`,
    "",
    "## What this firmware is",
    "A starter PlatformIO/Arduino scaffold for the Bloomii MVP greenhouse device: USB-powered",
    "ESP32, Wi-Fi telemetry, I2C temp/RH + light sensors, an analog capacitive soil probe, a",
    "status LED, a pair/reset button and a debug UART. It is a bring-up scaffold, not a product.",
    "",
    "## Hardware assumptions",
    "- ESP32-class module (pre-certified), USB-powered.",
    "- I2C temp/humidity + light sensors on the shared bus (with pull-ups).",
    "- Analog capacitive soil probe on an ADC1-capable pin, via analog protection/filter.",
    "- Status LED, pair/reset button, UART debug header.",
    "- Optional battery sense disabled by default.",
    "",
    "## Pin map",
    "| Signal | GPIO |",
    "| --- | --- |",
    `| I2C SDA | ${p.i2cSda} |`,
    `| I2C SCL | ${p.i2cScl} |`,
    `| Soil ADC | ${p.soilAdc} |`,
    `| Status LED | ${p.statusLed} |`,
    `| Pair/Reset button | ${p.pairButton} |`,
    `| UART TX | ${p.uartTx ?? "—"} |`,
    `| UART RX | ${p.uartRx ?? "—"} |`,
    `| Probe power (optional) | ${p.probePower ?? "disabled"} |`,
    `| Battery sense (optional) | ${p.batterySense ?? "disabled"} |`,
    "",
    "## Required libraries",
    "See `platformio.ini` `lib_deps`. Sensor libraries are TODO placeholders until the exact",
    "SHT/BH1750/VEML parts are chosen in Component Mapping.",
    "",
    "## Setup",
    "1. Install [PlatformIO](https://platformio.org/).",
    "2. Select the exact ESP32 board in `platformio.ini` (default `esp32dev` placeholder).",
    "3. Copy your Wi-Fi + backend values into `include/config.h` (NEVER commit real secrets).",
    "",
    "## Build / upload",
    "```bash",
    "pio run            # build",
    "pio run -t upload  # flash",
    "```",
    "",
    "## Serial monitor",
    "```bash",
    "pio device monitor -b 115200",
    "```",
    "",
    "## Wi-Fi setup placeholder",
    `Mode: ${config.wifiMode}. v1 uses hardcoded dev credentials in \`config.h\`. Captive-portal and`,
    "BLE provisioning are future TODOs.",
    "",
    "## Telemetry modes",
    `Transport: \`${config.telemetryTransport}\`. \`mock_serial\` prints the JSON payload to serial;`,
    "`http` POSTs to `BACKEND_URL` (TODO). Payload contract v" + TELEMETRY_PAYLOAD_VERSION + ".",
    "",
    "## Telemetry contract",
    exportTelemetryContractBrief(buildDefaultTelemetryContract(project)),
    "",
    "## Prototype test plan",
    exportTestPlanBrief(buildDefaultTestPlan(project)),
    "",
    "## Known TODOs",
    "- Select exact sensor libraries + I2C addresses.",
    "- Confirm ESP32 board + pinout + strapping pins.",
    "- Calibrate soil raw→category thresholds per probe/soil.",
    "- Implement HTTP/MQTT transport, OTA, local buffering, watchdog specifics.",
    "",
    "## Safety disclaimer",
    FIRMWARE_DISCLAIMER,
    "",
  ].join("\n");
}

function platformioIni(config: FirmwareConfig): string {
  return [
    "; Bloomii firmware skeleton — PlatformIO project",
    `; ${FIRMWARE_DISCLAIMER}`,
    "",
    "[env:esp32dev]",
    "platform = espressif32",
    `board = ${config.boardTarget}   ; TODO_SELECTED_ESP32_BOARD — confirm the exact module`,
    "framework = arduino",
    "monitor_speed = 115200",
    "",
    "lib_deps =",
    "    ; TODO: temp/RH sensor library for SHT3x/SHT4x (select after Component Mapping)",
    "    ; TODO: light sensor library for BH1750 or VEML7700",
    config.telemetryTransport === "http" || config.telemetryTransport === "mqtt"
      ? "    bblanchon/ArduinoJson @ ^7  ; JSON telemetry payload"
      : "    ; bblanchon/ArduinoJson @ ^7  ; add when telemetry JSON transport is enabled",
    "",
    "build_flags =",
    "    -DCORE_DEBUG_LEVEL=3",
    "    ; -DBLOOMII_TRANSPORT_HTTP  ; TODO enable when HTTP POST is implemented",
    "",
  ].join("\n");
}

function configH(project: Project, config: FirmwareConfig): string {
  const s = config.samplingIntervals;
  return [
    "#pragma once",
    header("config.h — device + build configuration"),
    "// SECURITY: never commit real Wi-Fi or backend secrets. These are DEV placeholders.",
    "",
    `#define DEVICE_ID "bloomii-dev-001"           // TODO: unique per device`,
    `#define FIRMWARE_VERSION "${config.firmwareVersion}"`,
    `#define TELEMETRY_PAYLOAD_VERSION "${TELEMETRY_PAYLOAD_VERSION}"`,
    "",
    `#define WIFI_SSID "TODO_DEV_SSID"             // placeholder`,
    `#define WIFI_PASSWORD "TODO_DEV_PASSWORD"     // placeholder — do NOT commit real secrets`,
    `#define BACKEND_URL "${config.backendEndpoint}"`,
    "",
    "// Sampling intervals (milliseconds)",
    `#define INTERVAL_TEMP_HUMIDITY_MS (${s.tempHumidityMin}UL * 60UL * 1000UL)`,
    `#define INTERVAL_LIGHT_MS         (${s.lightMin}UL * 60UL * 1000UL)`,
    `#define INTERVAL_SOIL_MS          (${s.soilMin}UL * 60UL * 1000UL)`,
    `#define INTERVAL_HEARTBEAT_MS     (${s.heartbeatMin}UL * 60UL * 1000UL)`,
    "",
    "// Stale / offline thresholds (guidance):",
    "//  - Mark a sensor value stale if older than ~3x its sampling interval.",
    "//  - Mark connectivity offline after N failed Wi-Fi reconnect attempts.",
    "",
    `#define WIFI_CONNECT_TIMEOUT_MS 15000UL`,
    `#define SOIL_AVERAGING_SAMPLES ${config.sensors.soil.averagingSamples}`,
    `#define WATCHDOG_ENABLED ${config.watchdogEnabled ? 1 : 0}`,
    `#define LOCAL_BUFFERING_ENABLED ${config.localBufferingEnabled ? 1 : 0}`,
    `#define OTA_ENABLED ${config.otaEnabledFuture ? 1 : 0}   // future TODO`,
    "",
    `// Product: ${project.productName} (rev ${project.revision})`,
    "",
  ].join("\n");
}

function pinsH(config: FirmwareConfig): string {
  const p = config.pins;
  const optional = (label: string, v?: number) => (v === undefined ? `// ${label} disabled by default` : `#define ${label} ${v}`);
  return [
    "#pragma once",
    header("pins.h — ESP32 pin assignments (generated from the pin map)"),
    "// WARNING: Verify the selected ESP32 module pinout and strapping pins before use.",
    pinComment(p.soilAdc),
    "",
    `#define PIN_I2C_SDA ${p.i2cSda}`,
    `#define PIN_I2C_SCL ${p.i2cScl}`,
    `#define PIN_SOIL_ADC ${p.soilAdc}`,
    `#define PIN_STATUS_LED ${p.statusLed}`,
    `#define PIN_PAIR_BUTTON ${p.pairButton}`,
    p.uartTx !== undefined ? `#define PIN_UART_TX ${p.uartTx}` : "// UART TX uses default U0",
    p.uartRx !== undefined ? `#define PIN_UART_RX ${p.uartRx}` : "// UART RX uses default U0",
    optional("PIN_PROBE_POWER", p.probePower),
    optional("PIN_BATTERY_SENSE", p.batterySense),
    "",
  ].join("\n");
}

function telemetryH(): string {
  const ex = TELEMETRY_EXAMPLE;
  return [
    "#pragma once",
    header("telemetry.h — telemetry payload contract"),
    "#include <Arduino.h>",
    "",
    "// Canonical Bloomii telemetry payload (contract v" + TELEMETRY_PAYLOAD_VERSION + "):",
    "/*",
    JSON.stringify(ex, null, 2),
    "*/",
    "",
    "struct TelemetryPayload {",
    "  const char* device_id;",
    "  const char* recorded_at;        // device time or backend time",
    "  float temperature_c;",
    "  float humidity_percent;",
    "  int   soil_moisture_raw;",
    "  const char* soil_moisture_status;   // wet | good | drying | dry | very_dry",
    "  int   light_level_raw;",
    "  const char* light_status;           // low | moderate | bright | very_bright",
    "  const char* power_status;           // usb_powered | battery",
    "  int   battery_percent;              // -1 == null",
    "  const char* connectivity_status;    // online | connecting | offline",
    "  int   signal_strength;              // RSSI dBm",
    "  const char* firmware_version;",
    "  const char* sensor_status;          // ok | degraded | error",
    "  const char* payload_version;",
    "};",
    "",
    "// Serialise the payload as JSON. TODO: use ArduinoJson when a real transport is enabled.",
    "String buildTelemetryJson(const TelemetryPayload& t);",
    "",
  ].join("\n");
}

function sensorsH(): string {
  return [
    "#pragma once",
    header("sensors.h — sensor module interfaces"),
    "#include <Arduino.h>",
    "",
    "struct TempHumidityReading { bool ok; float temperature_c; float humidity_percent; };",
    "struct LightReading { bool ok; int raw; const char* status; };",
    "struct SoilReading { bool ok; int raw; const char* status; bool plausible; };",
    "",
    "bool sensorsInit();",
    "TempHumidityReading readTempHumidity();",
    "LightReading readLight();",
    "SoilReading readSoil();",
    "",
  ].join("\n");
}

function mainCpp(config: FirmwareConfig): string {
  return [
    header("main.cpp — non-blocking millis() scheduler entry point"),
    '#include <Arduino.h>',
    '#include <Wire.h>',
    '#include "config.h"',
    '#include "pins.h"',
    '#include "sensors.h"',
    '#include "telemetry.h"',
    "",
    "// Forward declarations from the module files.",
    "void wifiBegin(); void wifiLoop(); const char* wifiStatusStr(); int wifiRssi();",
    "void ledBegin(); void ledSet(const char* state);",
    "void buttonBegin(); void buttonLoop();",
    "void telemetrySend(const TelemetryPayload& t);",
    "const char* devicePowerStatus(); const char* deviceSensorStatus();",
    "",
    "static unsigned long lastTempHum = 0, lastLight = 0, lastSoil = 0, lastHeartbeat = 0;",
    "static TempHumidityReading th; static LightReading lr; static SoilReading sr;",
    "",
    "void setup() {",
    "  Serial.begin(115200);",
    "  delay(100);",
    "  Serial.println(F(\"[boot] Bloomii firmware skeleton \" FIRMWARE_VERSION));",
    "  ledBegin(); ledSet(\"booting\");",
    "  pinMode(PIN_PAIR_BUTTON, INPUT_PULLUP);",
    "  buttonBegin();",
    "  Wire.begin(PIN_I2C_SDA, PIN_I2C_SCL);",
    "  if (!sensorsInit()) Serial.println(F(\"[warn] sensor init reported a problem\"));",
    config.watchdogEnabled ? "  // TODO: enable the hardware watchdog (esp_task_wdt_init)." : "  // Watchdog disabled in this config.",
    "  ledSet(\"connecting\");",
    "  wifiBegin();",
    "}",
    "",
    "static void sampleAndSend(bool heartbeat) {",
    "  ledSet(\"sending\");",
    "  TelemetryPayload t;",
    "  t.device_id = DEVICE_ID;",
    "  t.recorded_at = \"TODO_device_or_backend_time\";",
    "  t.temperature_c = th.ok ? th.temperature_c : NAN;",
    "  t.humidity_percent = th.ok ? th.humidity_percent : NAN;",
    "  t.soil_moisture_raw = sr.ok ? sr.raw : -1;",
    "  t.soil_moisture_status = sr.ok ? sr.status : \"unknown\";",
    "  t.light_level_raw = lr.ok ? lr.raw : -1;",
    "  t.light_status = lr.ok ? lr.status : \"unknown\";",
    "  t.power_status = devicePowerStatus();",
    "  t.battery_percent = -1;   // null unless battery sense is populated",
    "  t.connectivity_status = wifiStatusStr();",
    config.enabledFeatures.rssiInTelemetry ? "  t.signal_strength = wifiRssi();   // RSSI with every payload" : "  t.signal_strength = 0;",
    "  t.firmware_version = FIRMWARE_VERSION;",
    "  t.sensor_status = deviceSensorStatus();",
    "  t.payload_version = TELEMETRY_PAYLOAD_VERSION;",
    "  (void)heartbeat;",
    "  telemetrySend(t);",
    "  ledSet(strcmp(wifiStatusStr(), \"online\") == 0 ? \"online\" : \"error\");",
    "}",
    "",
    "void loop() {",
    "  const unsigned long now = millis();",
    "  wifiLoop();",
    "  buttonLoop();",
    "  if (now - lastTempHum >= INTERVAL_TEMP_HUMIDITY_MS) { lastTempHum = now; th = readTempHumidity(); }",
    "  if (now - lastLight >= INTERVAL_LIGHT_MS) { lastLight = now; lr = readLight(); }",
    "  if (now - lastSoil >= INTERVAL_SOIL_MS) { lastSoil = now; sr = readSoil(); }",
    "  if (now - lastHeartbeat >= INTERVAL_HEARTBEAT_MS) { lastHeartbeat = now; sampleAndSend(true); }",
    config.watchdogEnabled ? "  // TODO: esp_task_wdt_reset();" : "",
    "}",
    "",
  ].join("\n");
}

function tempHumidityCpp(config: FirmwareConfig): string {
  return [
    header("sensors_temp_humidity.cpp — I2C temp/RH placeholder"),
    '#include "sensors.h"',
    '#include "config.h"',
    "",
    `// TODO: select the actual sensor library for ${config.sensors.tempHumidity.candidateLibrary}.`,
    `// I2C address candidate: ${config.sensors.tempHumidity.i2cAddress}.`,
    "",
    "bool initTempHumidity() {",
    "  // TODO: begin the chosen SHT3x/SHT4x driver; return false on failure.",
    "  return true;",
    "}",
    "",
    "TempHumidityReading readTempHumidity() {",
    "  TempHumidityReading r{false, NAN, NAN};",
    "  // TODO: read the real sensor. Handle CRC + read failure by returning r.ok = false.",
    "  r.ok = false;  // placeholder until a driver is wired",
    "  return r;",
    "}",
    "",
  ].join("\n");
}

function lightCpp(config: FirmwareConfig): string {
  return [
    header("sensors_light.cpp — I2C light placeholder"),
    '#include "sensors.h"',
    "",
    `// TODO: select BH1750 or VEML7700 library (${config.sensors.light.candidateLibrary}).`,
    "// NOTE: this is ambient lux for CONTEXT only — it is NOT plant PAR/PPFD.",
    "",
    "static const char* lightCategory(int raw) {",
    "  // TODO: calibrate thresholds to the chosen part + optical window.",
    "  if (raw < 200) return \"low\";",
    "  if (raw < 1000) return \"moderate\";",
    "  if (raw < 8000) return \"bright\";",
    "  return \"very_bright\";",
    "}",
    "",
    "bool initLight() { return true; /* TODO begin driver */ }",
    "",
    "LightReading readLight() {",
    "  LightReading r{false, -1, \"unknown\"};",
    "  // TODO: read the real sensor; handle saturation/overflow.",
    "  r.ok = false;  // placeholder",
    "  if (r.ok) r.status = lightCategory(r.raw);",
    "  return r;",
    "}",
    "",
  ].join("\n");
}

function soilCpp(config: FirmwareConfig): string {
  const p = config.pins;
  const switched = config.sensors.soil.switchedProbePower && p.probePower !== undefined && p.probePower >= 0;
  return [
    header("sensors_soil.cpp — analog capacitive soil probe"),
    '#include "sensors.h"',
    '#include "config.h"',
    '#include "pins.h"',
    '#include <Arduino.h>',
    "",
    pinComment(p.soilAdc),
    "// TODO: calibrate raw→category thresholds PER PROBE and PER SOIL TYPE.",
    "",
    "static const char* soilCategory(int raw) {",
    "  // Placeholder thresholds — MUST be calibrated.",
    "  if (raw < 900) return \"wet\";",
    "  if (raw < 1500) return \"good\";",
    "  if (raw < 2200) return \"drying\";",
    "  if (raw < 3000) return \"dry\";",
    "  return \"very_dry\";",
    "}",
    "",
    "SoilReading readSoil() {",
    "  SoilReading r{false, -1, \"unknown\", true};",
    switched ? "  digitalWrite(PIN_PROBE_POWER, HIGH);   // enable switched probe power" : "  // Probe is always powered (no switch configured).",
    switched ? "  delay(50);                              // settle" : "",
    `  long acc = 0; const int N = SOIL_AVERAGING_SAMPLES;`,
    "  for (int i = 0; i < N; i++) { acc += analogRead(PIN_SOIL_ADC); delay(2); }",
    "  int raw = (int)(acc / N);",
    switched ? "  digitalWrite(PIN_PROBE_POWER, LOW);    // disable probe power to reduce corrosion" : "",
    "  // Detect implausible readings (rail = open/disconnected probe).",
    "  r.plausible = !(raw <= 5 || raw >= 4090);",
    "  r.raw = raw; r.ok = true; r.status = r.plausible ? soilCategory(raw) : \"unknown\";",
    "  return r;",
    "}",
    "",
  ].join("\n");
}

function wifiCpp(): string {
  return [
    header("wifi_manager.cpp — connect / reconnect / RSSI"),
    '#include <WiFi.h>',
    '#include "config.h"',
    "",
    "static unsigned long lastAttempt = 0;",
    "static const char* status = \"offline\";",
    "",
    "void wifiBegin() {",
    "  WiFi.mode(WIFI_STA);",
    "  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);",
    "  status = \"connecting\";",
    "}",
    "",
    "void wifiLoop() {",
    "  if (WiFi.status() == WL_CONNECTED) { status = \"online\"; return; }",
    "  status = \"connecting\";",
    "  const unsigned long now = millis();",
    "  if (now - lastAttempt > 10000UL) {   // simple reconnect backoff",
    "    lastAttempt = now;",
    "    WiFi.disconnect(); WiFi.begin(WIFI_SSID, WIFI_PASSWORD);",
    "    if (WiFi.status() != WL_CONNECTED && now > WIFI_CONNECT_TIMEOUT_MS) status = \"offline\";",
    "  }",
    "}",
    "",
    "const char* wifiStatusStr() { return status; }",
    "int wifiRssi() { return WiFi.status() == WL_CONNECTED ? WiFi.RSSI() : 0; }",
    "",
  ].join("\n");
}

function telemetryCpp(config: FirmwareConfig): string {
  const lines = [
    header("telemetry_client.cpp — payload build + transport"),
    '#include "telemetry.h"',
    '#include "config.h"',
    config.telemetryTransport === "http" ? '#include <HTTPClient.h>' : "",
    "",
    "String buildTelemetryJson(const TelemetryPayload& t) {",
    "  // TODO: use ArduinoJson for robust escaping when a real transport is enabled.",
    "  String s = \"{\";",
    "  s += \"\\\"device_id\\\":\\\"\" + String(t.device_id) + \"\\\",\";",
    "  s += \"\\\"recorded_at\\\":\\\"\" + String(t.recorded_at) + \"\\\",\";",
    "  s += \"\\\"temperature_c\\\":\" + String(t.temperature_c, 1) + \",\";",
    "  s += \"\\\"humidity_percent\\\":\" + String(t.humidity_percent, 1) + \",\";",
    "  s += \"\\\"soil_moisture_raw\\\":\" + String(t.soil_moisture_raw) + \",\";",
    "  s += \"\\\"soil_moisture_status\\\":\\\"\" + String(t.soil_moisture_status) + \"\\\",\";",
    "  s += \"\\\"light_level_raw\\\":\" + String(t.light_level_raw) + \",\";",
    "  s += \"\\\"light_status\\\":\\\"\" + String(t.light_status) + \"\\\",\";",
    "  s += \"\\\"power_status\\\":\\\"\" + String(t.power_status) + \"\\\",\";",
    "  s += \"\\\"battery_percent\\\":\" + String(t.battery_percent < 0 ? \"null\" : String(t.battery_percent)) + \",\";",
    "  s += \"\\\"connectivity_status\\\":\\\"\" + String(t.connectivity_status) + \"\\\",\";",
    "  s += \"\\\"signal_strength\\\":\" + String(t.signal_strength) + \",\";",
    "  s += \"\\\"firmware_version\\\":\\\"\" + String(t.firmware_version) + \"\\\",\";",
    "  s += \"\\\"sensor_status\\\":\\\"\" + String(t.sensor_status) + \"\\\",\";",
    "  s += \"\\\"payload_version\\\":\\\"\" + String(t.payload_version) + \"\\\"\";",
    "  s += \"}\";",
    "  return s;",
    "}",
    "",
    "void telemetrySend(const TelemetryPayload& t) {",
    "  String json = buildTelemetryJson(t);",
  ];
  if (config.telemetryTransport === "mock_serial") {
    lines.push('  Serial.println("[telemetry] " + json);   // mock_serial: print only');
    lines.push("  // TODO: switch to HTTP/MQTT transport when the backend is ready.");
  } else if (config.telemetryTransport === "http") {
    lines.push('  Serial.println("[telemetry] " + json);');
    lines.push("  // TODO: POST to BACKEND_URL:");
    lines.push("  // HTTPClient http; http.begin(BACKEND_URL); http.addHeader(\"Content-Type\", \"application/json\");");
    lines.push("  // int code = http.POST(json); http.end();");
  } else {
    lines.push('  Serial.println("[telemetry] " + json);');
    lines.push("  // TODO: publish over MQTT.");
  }
  if (config.localBufferingEnabled) {
    lines.push("  // TODO: buffer to flash/RTC when offline and flush on reconnect.");
  }
  lines.push("}", "");
  return lines.join("\n");
}

function statusLedCpp(): string {
  return [
    header("status_led.cpp — simple LED state machine"),
    '#include <Arduino.h>',
    '#include "pins.h"',
    "",
    "// States: booting | connecting | online | sending | error | pairing(future)",
    "void ledBegin() { pinMode(PIN_STATUS_LED, OUTPUT); digitalWrite(PIN_STATUS_LED, LOW); }",
    "",
    "void ledSet(const char* state) {",
    "  // TODO: implement non-blocking blink patterns per state.",
    "  if (strcmp(state, \"online\") == 0) digitalWrite(PIN_STATUS_LED, HIGH);",
    "  else if (strcmp(state, \"error\") == 0) digitalWrite(PIN_STATUS_LED, LOW);",
    "  else digitalWrite(PIN_STATUS_LED, HIGH);",
    "}",
    "",
  ].join("\n");
}

function buttonCpp(): string {
  return [
    header("button_handler.cpp — pair/reset button"),
    '#include <Arduino.h>',
    '#include "pins.h"',
    "",
    "void buttonBegin() { pinMode(PIN_PAIR_BUTTON, INPUT_PULLUP); }",
    "",
    "void buttonLoop() {",
    "  // TODO: debounce; short press = TODO; long press = pairing/reset (future);",
    "  //       very long press = factory reset (future).",
    "}",
    "",
  ].join("\n");
}

function deviceStatusCpp(config: FirmwareConfig): string {
  return [
    header("device_status.cpp — power + aggregate sensor status"),
    '#include "config.h"',
    "",
    `const char* devicePowerStatus() { return ${config.sensors.batterySense ? '"usb_powered"  /* TODO detect battery */' : '"usb_powered"'}; }`,
    "",
    "const char* deviceSensorStatus() {",
    "  // TODO: return ok | degraded | error based on the latest reads.",
    "  return \"ok\";",
    "}",
    "",
  ].join("\n");
}

function testReadme(): string {
  return [
    "# Firmware tests",
    "",
    "Placeholder for PlatformIO unit tests (`pio test`).",
    "TODO: add host-side tests for `soilCategory`, `lightCategory` and `buildTelemetryJson`.",
    "",
  ].join("\n");
}

/** Generate the full PlatformIO/Arduino project file set. */
export function generatePlatformioProject(project: Project, config: FirmwareConfig): GeneratedFile[] {
  return [
    { path: "README.md", content: readme(project, config), language: "markdown" },
    { path: "platformio.ini", content: platformioIni(config), language: "ini" },
    { path: "include/config.h", content: configH(project, config), language: "header" },
    { path: "include/pins.h", content: pinsH(config), language: "header" },
    { path: "include/telemetry.h", content: telemetryH(), language: "header" },
    { path: "include/sensors.h", content: sensorsH(), language: "header" },
    { path: "src/main.cpp", content: mainCpp(config), language: "cpp" },
    { path: "src/sensors_temp_humidity.cpp", content: tempHumidityCpp(config), language: "cpp" },
    { path: "src/sensors_light.cpp", content: lightCpp(config), language: "cpp" },
    { path: "src/sensors_soil.cpp", content: soilCpp(config), language: "cpp" },
    { path: "src/wifi_manager.cpp", content: wifiCpp(), language: "cpp" },
    { path: "src/telemetry_client.cpp", content: telemetryCpp(config), language: "cpp" },
    { path: "src/status_led.cpp", content: statusLedCpp(), language: "cpp" },
    { path: "src/button_handler.cpp", content: buttonCpp(), language: "cpp" },
    { path: "src/device_status.cpp", content: deviceStatusCpp(config), language: "cpp" },
    { path: "test/README.md", content: testReadme(), language: "markdown" },
    { path: "docs/bringup_checklist.md", content: generateBringupChecklist(project, config), language: "markdown" },
  ];
}
