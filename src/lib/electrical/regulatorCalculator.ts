import type { ElectricalWarning, RegulatorInput, RegulatorScenario } from "./electricalTypes";
import { round } from "./electricalTypes";

/**
 * Regulator sizing + thermal estimate.
 *
 * Linear:  Pd = (Vin − Vout) × Iload
 * Buck:    Pd ≈ Vout × Iload × (1 − eff) / eff
 * Temp rise = Pd × θJA ;  Tj ≈ Tambient + rise
 */

function w(severity: ElectricalWarning["severity"], code: string, message: string): ElectricalWarning {
  return { id: code, severity, code, message };
}

export function computeRegulator(input: RegulatorInput): RegulatorScenario {
  const iA = input.loadCurrentMa / 1000;
  const warnings: ElectricalWarning[] = [];

  let powerDissipationW: number;
  if (input.regulatorType === "buck") {
    const eff = Math.max(1, Math.min(99, input.efficiencyPercent)) / 100;
    powerDissipationW = (input.outputVoltage * iA * (1 - eff)) / eff;
    warnings.push(w("warning", "buck_switching_noise", "Switching noise can couple into the soil analog input — keep the buck away from the analog front-end and add filtering."));
    warnings.push(w("info", "buck_layout", "Buck layout is more complex (inductor, feedback, ground) — review EMI and layout with a PCB designer."));
  } else if (input.regulatorType === "linear") {
    powerDissipationW = (input.inputVoltage - input.outputVoltage) * iA;
    if (input.inputVoltage - input.outputVoltage < input.dropoutVoltage) warnings.push(w("critical", "reg_dropout", `Vin−Vout (${round(input.inputVoltage - input.outputVoltage, 2)} V) is below the assumed dropout (${input.dropoutVoltage} V) — the LDO may not regulate.`));
  } else {
    powerDissipationW = (input.inputVoltage - input.outputVoltage) * iA;
    warnings.push(w("warning", "reg_type_unknown", "Regulator type not chosen — thermal estimate assumes a linear/LDO worst case."));
  }

  const tempRise = input.thermalResistanceCPerW > 0 ? powerDissipationW * input.thermalResistanceCPerW : 0;
  const junction = input.ambientTempC + tempRise;

  if (input.thermalResistanceCPerW <= 0) warnings.push(w("warning", "no_thermal_data", "No thermal resistance (θJA) provided — temperature rise cannot be estimated."));
  if (tempRise >= 60) warnings.push(w("critical", "temp_rise_high", `Estimated temperature rise is ~${round(tempRise, 0)} °C — likely too hot; use a buck, larger package, or lower load.`));
  else if (tempRise >= 30) warnings.push(w("warning", "temp_rise_moderate", `Estimated temperature rise is ~${round(tempRise, 0)} °C — check against the package rating and airflow.`));
  if (input.ambientTempC >= 40) warnings.push(w("warning", "greenhouse_ambient", `Hot-day greenhouse ambient (${input.ambientTempC} °C) leaves little thermal headroom — junction ~${round(junction, 0)} °C.`));
  warnings.push(w("info", "reg_near_temp_sensor", "Keep the regulator away from the temp/RH sensor — its heat biases readings."));

  return {
    ...input,
    powerDissipationW: round(powerDissipationW, 2),
    estimatedTempRiseC: round(tempRise, 1),
    estimatedJunctionTempC: round(junction, 1),
    warnings,
  };
}
