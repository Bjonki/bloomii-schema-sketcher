import type { AdcInput, AdcScenario, ElectricalWarning } from "./electricalTypes";
import { round } from "./electricalTypes";

/**
 * Soil ADC / RC-filter sanity check.
 *
 * Counts:  full-scale = 2^bits − 1 ;  count(V) = round(V / Vref × full-scale)
 * RC time constant:  τ = R × C  (R in Ω, C in F) ;  settling ≈ 5τ
 * ESP32 note: use an ADC1 pin — ADC2 is unusable while Wi-Fi is active.
 */

function w(severity: ElectricalWarning["severity"], code: string, message: string): ElectricalWarning {
  return { id: code, severity, code, message };
}

export function computeAdc(input: AdcInput): AdcScenario {
  const full = 2 ** input.adcResolutionBits - 1;
  const toCount = (v: number) => Math.max(0, Math.min(full, Math.round((v / input.adcReferenceVoltage) * full)));
  const minCount = toCount(input.expectedMinVoltage);
  const maxCount = toCount(input.expectedMaxVoltage);

  // Filter R sees the series resistance in the charging path.
  const rOhms = input.filterResistanceOhms + input.seriesResistanceOhms;
  const cFarads = input.filterCapacitanceUf * 1e-6;
  const tauMs = round(rOhms * cFarads * 1000, 3);
  const settlingMs = round(tauMs * 5, 3);

  const warnings: ElectricalWarning[] = [];
  if (input.expectedMaxVoltage > input.adcReferenceVoltage) warnings.push(w("critical", "adc_over_range", `Expected max input (${input.expectedMaxVoltage} V) exceeds the ADC reference (${input.adcReferenceVoltage} V) — it will clip. Add a divider or attenuation.`));
  if (input.filterResistanceOhms > 10000) warnings.push(w("warning", "adc_high_impedance", `Filter series resistance (${input.filterResistanceOhms} Ω) is high — the ADC sample-and-hold may not settle. Keep source impedance low or increase settling time.`));
  if (input.seriesResistanceOhms <= 0) warnings.push(w("warning", "adc_no_protection", "No series/protection resistance on the external soil line — add series R + RC filter + ESD clamp before the ADC."));
  if (input.usesAdc2WithWifi) warnings.push(w("critical", "adc2_wifi", "This input is on an ADC2 pin — ADC2 is unusable while Wi-Fi is active. Route the soil input to an ADC1 pin."));
  warnings.push(w("info", "adc_settling_firmware", `Recommended settling before sampling ≈ ${settlingMs} ms — make sure the firmware waits at least this long after powering/selecting the probe.`));

  return {
    ...input,
    adcCountMax: full,
    minCount,
    maxCount,
    rcTimeConstantMs: tauMs,
    recommendedSettlingTimeMs: settlingMs,
    warnings,
  };
}
