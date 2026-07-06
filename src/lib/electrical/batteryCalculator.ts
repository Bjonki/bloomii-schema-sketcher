import type { BatteryConclusion, BatteryInput, BatteryScenario, ElectricalWarning } from "./electricalTypes";
import { round } from "./electricalTypes";

/**
 * Battery feasibility (OPTIONAL — Bloomii Rev 0.1 is USB-first).
 *
 * Duty cycle:  duty = wakeActiveSeconds / (telemetryIntervalMinutes × 60)
 * Effective avg = activeAvg × duty + sleep × (1 − duty)
 * Runtime (h) = capacity(mAh) × (eff/100) / effectiveAvg(mA)
 *
 * The default conclusion is deliberately conservative — real battery operation
 * must be validated separately, not assumed from this calculator.
 */

function w(severity: ElectricalWarning["severity"], code: string, message: string): ElectricalWarning {
  return { id: code, severity, code, message };
}

export function computeBattery(input: BatteryInput): BatteryScenario {
  const period = Math.max(1, input.telemetryIntervalMinutes) * 60;
  const duty = Math.max(0, Math.min(1, input.wakeActiveSeconds / period));
  const effectiveAvg = input.averageActiveCurrentMa * duty + input.sleepCurrentMa * (1 - duty);
  const eff = Math.max(1, Math.min(100, input.regulatorEfficiencyPercent)) / 100;
  const runtimeHours = effectiveAvg > 0 ? (input.batteryCapacityMah * eff) / effectiveAvg : 0;
  const runtimeDays = runtimeHours / 24;

  let conclusion: BatteryConclusion;
  if (runtimeDays >= 60) conclusion = "feasible";
  else if (runtimeDays >= 14) conclusion = "marginal";
  else conclusion = "not_feasible";

  const warnings: ElectricalWarning[] = [];
  warnings.push(w("info", "battery_usb_first", "Bloomii Rev 0.1 is USB-first. Treat this as a feasibility estimate only — do not commit to battery without a dedicated test."));
  warnings.push(w("warning", "battery_wifi_duty", "Wi-Fi transmit bursts dominate battery energy — careful duty cycling and long telemetry intervals are essential."));
  if (input.sleepCurrentMa > 1) warnings.push(w("warning", "battery_sleep_high", `Sleep current (${input.sleepCurrentMa} mA) is high for battery use — deep-sleep well under 1 mA is usually needed.`));
  if (conclusion === "not_feasible") warnings.push(w("warning", "battery_short_runtime", `Estimated runtime is ~${round(runtimeDays, 1)} days — likely too short without stronger duty cycling.`));
  warnings.push(w("info", "battery_needs_testing", "A rechargeable battery + charger should remain a separate, intentionally-selected sub-project — not bolted onto Rev 0.1."));

  return {
    ...input,
    effectiveAverageCurrentMa: round(effectiveAvg, 2),
    estimatedRuntimeHours: round(runtimeHours, 0),
    estimatedRuntimeDays: round(runtimeDays, 1),
    conclusion,
    warnings,
  };
}
