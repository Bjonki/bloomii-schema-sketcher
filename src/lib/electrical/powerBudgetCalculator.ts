import type {
  ElectricalAssumption,
  ElectricalWarning,
  PowerBudget,
  PowerConsumer,
  SamplingImpact,
  UsbMargin,
} from "./electricalTypes";
import { round } from "./electricalTypes";

/**
 * Power / current budget + USB margin + sampling-interval impact.
 * Pure, deterministic, with explicit formulas.
 */

export function assumptionValue(assumptions: ElectricalAssumption[], id: string, fallback: number): number {
  return assumptions.find((a) => a.id === id)?.value ?? fallback;
}

function w(severity: ElectricalWarning["severity"], code: string, message: string): ElectricalWarning {
  return { id: code, severity, code, message };
}

/** Average current of one consumer: active×duty + sleep×(1−duty). */
export function consumerAverageMa(c: PowerConsumer): number {
  const duty = Math.max(0, Math.min(100, c.activeDutyCyclePercent)) / 100;
  return c.activeCurrentMa * duty + c.sleepCurrentMa * (1 - duty);
}

export function computePowerBudget(
  consumers: PowerConsumer[],
  assumptions: ElectricalAssumption[],
  railName: string,
  voltage: number,
): PowerBudget {
  const rated = assumptionValue(assumptions, "asm_reg_rated", 600);
  const marginPct = assumptionValue(assumptions, "asm_power_margin", 30);

  const totalActive = consumers.reduce((s, c) => s + c.activeCurrentMa, 0);
  const totalPeak = consumers.reduce((s, c) => s + c.peakCurrentMa, 0);
  const totalAverage = consumers.reduce((s, c) => s + consumerAverageMa(c), 0);
  const recommended = round(totalPeak * (1 + marginPct / 100), 0);
  const margin = totalPeak > 0 ? round(((rated - totalPeak) / totalPeak) * 100, 0) : 0;

  const esp32 = consumers.find((c) => c.relatedBlockId === "esp32");
  const warnings: ElectricalWarning[] = [];
  if (esp32 && rated < esp32.peakCurrentMa) warnings.push(w("critical", "reg_below_esp32_peak", `Assumed regulator rating (${rated} mA) is below the ESP32 Wi-Fi peak (${esp32.peakCurrentMa} mA).`));
  if (margin < 20) warnings.push(w("warning", "reg_margin_low", `Regulator margin over worst-case peak is ${margin}% (< 20%). Size up or reduce peak load.`));
  const lowConf = consumers.filter((c) => c.confidence === "low");
  if (lowConf.length) warnings.push(w("warning", "low_confidence_current", `${lowConf.length} consumer current(s) are low-confidence assumptions — verify before PCB.`));
  if (esp32 && esp32.confidence === "low") warnings.push(w("warning", "esp32_peak_unknown", "ESP32 peak current is a placeholder assumption — confirm from the selected module datasheet."));

  return {
    id: "budget_main",
    railName,
    voltage,
    consumers,
    totalActiveCurrentMa: round(totalActive, 1),
    totalPeakCurrentMa: round(totalPeak, 1),
    totalEstimatedAverageCurrentMa: round(totalAverage, 1),
    recommendedRegulatorCurrentMa: recommended,
    ratedRegulatorCurrentMa: rated,
    marginPercent: margin,
    warnings,
  };
}

export function computeUsbMargin(devicePeakMa: number, assumptions: ElectricalAssumption[]): UsbMargin {
  const supply = assumptionValue(assumptions, "asm_usb_supply", 500);
  const marginMa = round(supply - devicePeakMa, 0);
  const marginPercent = devicePeakMa > 0 ? round(((supply - devicePeakMa) / devicePeakMa) * 100, 0) : 0;
  const warnings: ElectricalWarning[] = [];
  if (supply < devicePeakMa) warnings.push(w("critical", "usb_below_peak", `Assumed USB supply (${supply} mA) is below the device peak (${devicePeakMa} mA).`));
  else if (marginPercent < 20) warnings.push(w("warning", "usb_margin_low", `USB current margin is ${marginPercent}% (< 20%).`));
  warnings.push(w("info", "usb_cable_note", "A weak charger or thin/long cable can sag under Wi-Fi bursts — test with the real supply + cable."));
  return { supplyCurrentMa: supply, devicePeakCurrentMa: round(devicePeakMa, 1), marginMa, marginPercent, warnings };
}

export interface FirmwareIntervals {
  tempHumidityMin: number;
  soilMin: number;
  lightMin: number;
  heartbeatMin: number;
}

export function samplingImpact(intervals: FirmwareIntervals): SamplingImpact {
  const values = [intervals.tempHumidityMin, intervals.soilMin, intervals.lightMin, intervals.heartbeatMin].filter((n) => n > 0);
  const fastest = values.length ? Math.min(...values) : 0;
  const notes: string[] = [
    "USB prototype: frequent readings are acceptable — power comes from USB.",
    "Battery candidate: intervals matter — longer intervals extend runtime.",
    "Wi-Fi dominates energy if the device wakes and transmits frequently.",
    "Battery operation should be validated in a separate feasibility test, not assumed.",
  ];
  if (fastest > 0 && fastest < 5) notes.push(`Fastest interval is ${fastest} min — fine on USB, but costly on battery due to frequent Wi-Fi wakes.`);
  return {
    tempHumidityMin: intervals.tempHumidityMin,
    soilMin: intervals.soilMin,
    lightMin: intervals.lightMin,
    heartbeatMin: intervals.heartbeatMin,
    fastestIntervalMin: fastest,
    notes,
  };
}
