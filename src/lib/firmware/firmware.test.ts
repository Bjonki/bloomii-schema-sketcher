import { describe, it, expect } from "vitest";
import { createDefaultBloomiiProject } from "@/data/defaultProject";
import {
  buildDefaultFirmwareConfig,
  derivePins,
  extractGpio,
  firmwareFolderName,
  generateBringupChecklist,
  generateEspIdfScaffold,
  generateFirmwareBundle,
  generateFirmwareProject,
  generatePlatformioProject,
  firmwareReadme,
  validateFirmware,
} from "@/lib/firmware";
import {
  generateFwBringup,
  generateFwLibraries,
  generateFwPinRisks,
  generateFwReady,
  generateFwTelemetryMissing,
  generateFwVerify,
} from "@/lib/copilot/firmwareAdvisor";

const project = createDefaultBloomiiProject();
const config = buildDefaultFirmwareConfig(project);

describe("default firmware config", () => {
  it("derives pins from the pin map (soil on ADC1)", () => {
    const pins = derivePins(project);
    expect(pins.soilAdc).toBe(34);
    expect(pins.i2cSda).toBe(21);
    expect(pins.i2cScl).toBe(22);
  });
  it("extractGpio parses GPIO labels", () => {
    expect(extractGpio("GPIO34")).toBe(34);
    expect(extractGpio("GPIO1 (U0TXD)")).toBe(1);
    expect(extractGpio("EN")).toBe(-1);
  });
  it("defaults to PlatformIO + mock_serial + 15 min soil interval", () => {
    expect(config.targetFramework).toBe("platformio_arduino");
    expect(config.telemetryTransport).toBe("mock_serial");
    expect(config.samplingIntervals.soilMin).toBe(15);
    expect(config.enabledFeatures.rssiInTelemetry).toBe(true);
  });
});

describe("platformio generator", () => {
  const files = generatePlatformioProject(project, config);
  const byPath = (p: string) => files.find((f) => f.path === p)?.content ?? "";
  it("emits the full expected file set", () => {
    for (const path of [
      "README.md",
      "platformio.ini",
      "include/config.h",
      "include/pins.h",
      "include/telemetry.h",
      "include/sensors.h",
      "src/main.cpp",
      "src/sensors_temp_humidity.cpp",
      "src/sensors_light.cpp",
      "src/sensors_soil.cpp",
      "src/wifi_manager.cpp",
      "src/telemetry_client.cpp",
      "src/status_led.cpp",
      "src/button_handler.cpp",
      "src/device_status.cpp",
      "test/README.md",
      "docs/bringup_checklist.md",
    ]) {
      expect(files.some((f) => f.path === path)).toBe(true);
    }
  });
  it("pins.h defines the required constants", () => {
    const pinsH = byPath("include/pins.h");
    for (const c of ["PIN_I2C_SDA", "PIN_I2C_SCL", "PIN_SOIL_ADC", "PIN_STATUS_LED", "PIN_PAIR_BUTTON"]) {
      expect(pinsH).toContain(c);
    }
    expect(pinsH).toMatch(/ADC1/);
  });
  it("config.h carries secrets as placeholders + sampling intervals", () => {
    const cfgH = byPath("include/config.h");
    expect(cfgH).toContain("FIRMWARE_VERSION");
    expect(cfgH).toContain("WIFI_SSID");
    expect(cfgH).toMatch(/TODO/);
    expect(cfgH).toContain("INTERVAL_SOIL_MS");
  });
  it("main.cpp uses a millis scheduler, not long delays", () => {
    const main = byPath("src/main.cpp");
    expect(main).toContain("millis()");
    expect(main).toContain("void loop()");
    expect(main).not.toMatch(/delay\(\s*\d{4,}\s*\)/);
  });
  it("soil module averages samples and maps categories", () => {
    const soil = byPath("src/sensors_soil.cpp");
    expect(soil).toContain("SOIL_AVERAGING_SAMPLES");
    expect(soil).toMatch(/wet|drying|very_dry/);
  });
  it("telemetry client builds JSON with the contract fields", () => {
    const t = byPath("src/telemetry_client.cpp");
    expect(t).toContain("soil_moisture_status");
    expect(t).toContain("payload_version");
  });
});

describe("esp-idf scaffold + bundle + readme", () => {
  it("esp-idf is a TODO scaffold", () => {
    const idf = generateEspIdfScaffold(project, { ...config, targetFramework: "esp_idf_future" });
    expect(idf.some((f) => f.path === "main/main.c")).toBe(true);
    expect(idf.find((f) => f.path === "README.md")?.content).toMatch(/TODO scaffold/i);
  });
  it("generateFirmwareProject dispatches on framework", () => {
    expect(generateFirmwareProject(project, config).some((f) => f.path === "platformio.ini")).toBe(true);
    expect(generateFirmwareProject(project, { ...config, targetFramework: "esp_idf_future" }).some((f) => f.path === "CMakeLists.txt")).toBe(true);
  });
  it("bundle concatenates files under the rev folder", () => {
    const folder = firmwareFolderName(project);
    const bundle = generateFirmwareBundle(project, config);
    expect(bundle).toContain(`${folder}/src/main.cpp`);
    expect(firmwareReadme(project, config)).toMatch(/Firmware Skeleton/);
  });
  it("bring-up checklist has 17 numbered steps", () => {
    const md = generateBringupChecklist(project, config);
    expect(md).toMatch(/1\. \[ \]/);
    expect(md).toMatch(/17\. \[ \]/);
  });
});

describe("firmware validation", () => {
  it("passes for the default soil-on-ADC1 config", () => {
    const issues = validateFirmware(project, config);
    expect(issues.find((i) => i.id === "soil_on_adc2")).toBeUndefined();
    expect(issues.find((i) => i.id === "no_soil_adc")).toBeUndefined();
  });
  it("flags soil on an ADC2 pin", () => {
    const bad = { ...config, pins: { ...config.pins, soilAdc: 25 } };
    expect(validateFirmware(project, bad).find((i) => i.id === "soil_on_adc2")?.severity).toBe("critical");
  });
  it("flags unresolved sensor libraries", () => {
    expect(validateFirmware(project, config).some((i) => i.id === "libs_unresolved")).toBe(true);
  });
});

describe("copilot firmware advisor", () => {
  it("answers all six firmware questions", () => {
    expect(generateFwReady(project, config).content).toMatch(/readiness/i);
    expect(generateFwPinRisks(project, config).content).toMatch(/ADC/i);
    expect(generateFwVerify(project, config).content).toMatch(/verify/i);
    expect(generateFwLibraries(project, config).content).toMatch(/librar/i);
    expect(generateFwTelemetryMissing(project, config).content).toMatch(/telemetry/i);
    expect(generateFwBringup(project, config).content).toMatch(/bring-up order/i);
  });
});
