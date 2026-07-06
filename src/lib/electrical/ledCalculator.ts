import type { ElectricalWarning, LedInput, LedScenario } from "./electricalTypes";
import { round } from "./electricalTypes";

/**
 * LED series-resistor calculator.
 *
 * R = (Vsupply − Vf) / I ;  nearest E12 standard value
 * Pd = I² × R
 */

const E12: number[] = [];
for (const decade of [1, 10, 100, 1000, 10000]) {
  for (const base of [10, 12, 15, 18, 22, 27, 33, 39, 47, 56, 68, 82]) E12.push((base * decade) / 10);
}

function nearestStandard(value: number): number {
  return E12.reduce((best, r) => (Math.abs(r - value) < Math.abs(best - value) ? r : best), E12[0]);
}

function w(severity: ElectricalWarning["severity"], code: string, message: string): ElectricalWarning {
  return { id: code, severity, code, message };
}

export function computeLed(input: LedInput): LedScenario {
  const warnings: ElectricalWarning[] = [];
  const iA = input.targetCurrentMa / 1000;

  if (input.ledForwardVoltage >= input.supplyVoltage) {
    warnings.push(w("critical", "led_vf_too_high", `LED forward voltage (${input.ledForwardVoltage} V) is ≥ the supply (${input.supplyVoltage} V) — the LED will not light. Use a lower-Vf LED or a boost.`));
    return { ...input, calculatedResistorOhms: 0, nearestStandardOhms: 0, actualCurrentMa: 0, powerDissipationMw: 0, warnings };
  }

  const rCalc = (input.supplyVoltage - input.ledForwardVoltage) / iA;
  const rStd = nearestStandard(rCalc);
  const actualMa = round(((input.supplyVoltage - input.ledForwardVoltage) / rStd) * 1000, 2);
  const pdMw = round(actualMa * actualMa * rStd / 1000, 2); // I(mA)²×R/1000 = mW

  if (input.targetCurrentMa > 5) warnings.push(w("warning", "led_current_high", `Target current (${input.targetCurrentMa} mA) is high for a status LED — a subtle 1–3 mA indicator saves power and reduces noise; consider sun visibility separately.`));
  warnings.push(w("info", "led_visibility", "Greenhouse sun can wash out a dim LED — balance visibility against power/noise, or use a brief blink pattern rather than steady high current."));

  return {
    ...input,
    calculatedResistorOhms: round(rCalc, 0),
    nearestStandardOhms: rStd,
    actualCurrentMa: actualMa,
    powerDissipationMw: pdMw,
    warnings,
  };
}
