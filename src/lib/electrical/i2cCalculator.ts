import type { ElectricalWarning, I2cInput, I2CPullupScenario } from "./electricalTypes";
import { round } from "./electricalTypes";

/**
 * I2C pull-up sanity check.
 *
 * Rise time (10–90%): t ≈ 0.8473 × R × Cbus
 * Max rise time: 1000 ns (standard 100 kHz) / 300 ns (fast 400 kHz)
 * Min pull-up (sink limit): Rmin ≈ (Vbus − Vol) / Iol, with Vol=0.4 V, Iol=3 mA
 */

function w(severity: ElectricalWarning["severity"], code: string, message: string): ElectricalWarning {
  return { id: code, severity, code, message };
}

export function computeI2c(input: I2cInput): I2CPullupScenario {
  const riseNs = round(0.8473 * input.pullupOhms * input.busCapacitancePf * 1e-3, 0); // R(Ω)×C(pF)→ns
  const maxRiseTimeNs = input.speedMode === "fast_400khz" ? 300 : 1000;
  const minPullupOhms = round((input.busVoltage - 0.4) / 0.003, 0);

  const warnings: ElectricalWarning[] = [];
  if (riseNs > maxRiseTimeNs) warnings.push(w("warning", "i2c_rise_slow", `Estimated rise time (~${riseNs} ns) exceeds the ${maxRiseTimeNs} ns limit for ${input.speedMode === "fast_400khz" ? "400 kHz" : "100 kHz"} — use stronger (lower-Ω) pull-ups or reduce capacitance.`));
  if (input.pullupOhms < minPullupOhms) warnings.push(w("warning", "i2c_pullup_strong", `Pull-up (${input.pullupOhms} Ω) is below the ~${minPullupOhms} Ω sink limit — the bus may not pull low enough.`));
  if (riseNs < maxRiseTimeNs * 0.25) warnings.push(w("info", "i2c_pullup_headroom", "Plenty of rise-time headroom — you could use weaker pull-ups to save power if needed."));
  warnings.push(w("info", "i2c_verify_capacitance", `Bus capacitance is an estimate (${input.busCapacitancePf} pF for ${input.devicesCount} device(s) + traces) — verify against the real layout and device datasheets.`));

  return { ...input, estimatedRiseTimeNs: riseNs, maxRiseTimeNs, minPullupOhms, warnings };
}
