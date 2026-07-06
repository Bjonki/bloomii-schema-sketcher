import { describe, expect, it } from "vitest";
import {
  buildDefaultAdcInput,
  buildDefaultAssumptions,
  buildDefaultBatteryInput,
  buildDefaultConsumers,
  buildDefaultI2cInput,
  buildDefaultLedInput,
  buildDefaultRegulatorInput,
  collectAllWarnings,
  computeAdc,
  computeBattery,
  computeElectricalReadiness,
  computeI2c,
  computeLed,
  computePowerBudget,
  computeRegulator,
  computeUsbMargin,
  exportElectricalBudgetReport,
  exportPowerBudgetCsv,
  DEFAULT_RAIL_NAME,
  DEFAULT_RAIL_VOLTAGE,
  type ElectricalDeps,
} from "./index";

function deps(): ElectricalDeps {
  return {
    assumptions: buildDefaultAssumptions(),
    consumers: buildDefaultConsumers(),
    railName: DEFAULT_RAIL_NAME,
    voltage: DEFAULT_RAIL_VOLTAGE,
    regulatorInput: buildDefaultRegulatorInput(),
    batteryInput: buildDefaultBatteryInput(),
    i2cInput: buildDefaultI2cInput(),
    adcInput: buildDefaultAdcInput(),
    ledInput: buildDefaultLedInput(),
  };
}

describe("power budget", () => {
  it("sums active + peak and computes margin", () => {
    const b = computePowerBudget(buildDefaultConsumers(), buildDefaultAssumptions(), DEFAULT_RAIL_NAME, DEFAULT_RAIL_VOLTAGE);
    expect(b.totalPeakCurrentMa).toBeGreaterThan(350); // ESP32 peak dominates
    expect(b.recommendedRegulatorCurrentMa).toBeGreaterThan(b.totalPeakCurrentMa);
    expect(b.warnings.some((w) => w.code === "esp32_peak_unknown")).toBe(true);
  });

  it("flags a regulator below the ESP32 peak as critical", () => {
    const asm = buildDefaultAssumptions().map((a) => (a.id === "asm_reg_rated" ? { ...a, value: 200 } : a));
    const b = computePowerBudget(buildDefaultConsumers(), asm, DEFAULT_RAIL_NAME, DEFAULT_RAIL_VOLTAGE);
    expect(b.warnings.some((w) => w.code === "reg_below_esp32_peak" && w.severity === "critical")).toBe(true);
  });

  it("computes USB margin", () => {
    const usb = computeUsbMargin(400, buildDefaultAssumptions());
    expect(usb.marginMa).toBe(100);
  });
});

describe("regulator", () => {
  it("computes linear dissipation and temp rise", () => {
    const r = computeRegulator({ ...buildDefaultRegulatorInput(), regulatorType: "linear", inputVoltage: 5, outputVoltage: 3.3, loadCurrentMa: 400, thermalResistanceCPerW: 50 });
    // Pd = (5-3.3)*0.4 = 0.68 W ; rise = 0.68*50 = 34 °C
    expect(r.powerDissipationW).toBeCloseTo(0.68, 2);
    expect(r.estimatedTempRiseC).toBeCloseTo(34, 0);
    expect(r.warnings.some((w) => w.code === "greenhouse_ambient")).toBe(true);
  });

  it("buck dissipates less and warns about noise", () => {
    const r = computeRegulator({ ...buildDefaultRegulatorInput(), regulatorType: "buck", efficiencyPercent: 90 });
    expect(r.warnings.some((w) => w.code === "buck_switching_noise")).toBe(true);
    expect(r.powerDissipationW).toBeLessThan(0.68);
  });
});

describe("battery / i2c / adc / led", () => {
  it("computes a conservative battery runtime", () => {
    const b = computeBattery(buildDefaultBatteryInput());
    expect(b.estimatedRuntimeDays).toBeGreaterThan(0);
    expect(b.warnings.some((w) => w.code === "battery_usb_first")).toBe(true);
  });

  it("computes I2C rise time", () => {
    const i = computeI2c(buildDefaultI2cInput());
    // 0.8473 * 4700 * 100pF = ~398 ns
    expect(i.estimatedRiseTimeNs).toBeGreaterThan(300);
    expect(i.estimatedRiseTimeNs).toBeLessThan(500);
  });

  it("flags ADC over-range and ADC2+Wi-Fi", () => {
    const a = computeAdc({ ...buildDefaultAdcInput(), expectedMaxVoltage: 4.0, usesAdc2WithWifi: true });
    expect(a.warnings.some((w) => w.code === "adc_over_range" && w.severity === "critical")).toBe(true);
    expect(a.warnings.some((w) => w.code === "adc2_wifi" && w.severity === "critical")).toBe(true);
  });

  it("computes an LED resistor and nearest standard", () => {
    const l = computeLed({ id: "x", supplyVoltage: 3.3, ledForwardVoltage: 2.0, targetCurrentMa: 2 });
    // R = (3.3-2)/0.002 = 650 Ω
    expect(l.calculatedResistorOhms).toBeCloseTo(650, 0);
    expect(l.nearestStandardOhms).toBeGreaterThan(0);
  });
});

describe("aggregation + exports", () => {
  it("collects warnings and computes readiness deterministically", () => {
    const d = deps();
    const w1 = collectAllWarnings(d);
    const w2 = collectAllWarnings(d);
    expect(w1).toEqual(w2);
    const r = computeElectricalReadiness(d);
    expect(r.score).toBeGreaterThanOrEqual(0);
    expect(r.score).toBeLessThanOrEqual(100);
    expect(r.hasCurrentBudget).toBe(true);
  });

  it("renders the report and CSV", () => {
    const d = deps();
    expect(exportElectricalBudgetReport(d)).toContain("# Bloomii Electrical Budget Report");
    const csv = exportPowerBudgetCsv(d);
    expect(csv.split("\r\n")[0]).toContain("Consumer");
    expect(csv).toContain("TOTAL");
  });
});
