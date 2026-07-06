import { toCsv } from "@/lib/export/exportTypes";
import {
  BATTERY_CONCLUSION_LABEL,
  CONFIDENCE_LABEL,
  ELECTRICAL_DISCLAIMER,
  REGULATOR_TYPE_LABEL,
  SOURCE_LABEL,
  SPEED_MODE_LABEL,
  sortWarnings,
  type AdcInput,
  type BatteryInput,
  type ElectricalAssumption,
  type ElectricalWarning,
  type I2cInput,
  type LedInput,
  type PowerConsumer,
  type RegulatorInput,
} from "./electricalTypes";
import { computePowerBudget, computeUsbMargin } from "./powerBudgetCalculator";
import { computeRegulator } from "./regulatorCalculator";
import { computeBattery } from "./batteryCalculator";
import { computeI2c } from "./i2cCalculator";
import { computeAdc } from "./adcCalculator";
import { computeLed } from "./ledCalculator";

/**
 * Electrical budget exports + cross-module aggregation.
 *
 * 1. electrical_budget_report.md
 * 2. power_budget.csv
 * 3. regulator_sizing_note.md
 * 4. battery_feasibility_note.md
 * 5. soil_adc_filter_note.md
 * 6. electrical_assumptions.csv
 */

export interface ElectricalDeps {
  assumptions: ElectricalAssumption[];
  consumers: PowerConsumer[];
  railName: string;
  voltage: number;
  regulatorInput: RegulatorInput;
  batteryInput: BatteryInput;
  i2cInput: I2cInput;
  adcInput: AdcInput;
  ledInput: LedInput;
}

export function computeAll(deps: ElectricalDeps) {
  const budget = computePowerBudget(deps.consumers, deps.assumptions, deps.railName, deps.voltage);
  const usb = computeUsbMargin(budget.totalPeakCurrentMa, deps.assumptions);
  const regulator = computeRegulator(deps.regulatorInput);
  const battery = computeBattery(deps.batteryInput);
  const i2c = computeI2c(deps.i2cInput);
  const adc = computeAdc(deps.adcInput);
  const led = computeLed(deps.ledInput);
  return { budget, usb, regulator, battery, i2c, adc, led };
}

/** All warnings across calculators (deduped, sorted critical→info). */
export function collectAllWarnings(deps: ElectricalDeps): ElectricalWarning[] {
  const all = computeAll(deps);
  const merged = [
    ...all.budget.warnings,
    ...all.usb.warnings,
    ...all.regulator.warnings,
    ...all.adc.warnings,
    ...all.i2c.warnings,
    ...all.led.warnings,
  ];
  const seen = new Set<string>();
  return sortWarnings(merged.filter((w) => (seen.has(w.code) ? false : (seen.add(w.code), true))));
}

export interface ElectricalReadiness {
  score: number;
  critical: number;
  warnings: number;
  hasCurrentBudget: boolean;
  label: string;
}

export function computeElectricalReadiness(deps: ElectricalDeps): ElectricalReadiness {
  const warnings = collectAllWarnings(deps);
  const critical = warnings.filter((w) => w.severity === "critical").length;
  const warn = warnings.filter((w) => w.severity === "warning").length;
  const hasBudget = deps.consumers.length > 0;
  const score = Math.max(0, Math.min(100, 100 - critical * 25 - warn * 5 - (hasBudget ? 0 : 20)));
  const label = critical > 0
    ? `${critical} critical electrical issue(s) to resolve before PCB.`
    : warn > 0
      ? `${warn} electrical warning(s) to review (assumptions, not facts).`
      : "No critical electrical issues in the current assumptions.";
  return { score, critical, warnings: warn, hasCurrentBudget: hasBudget, label };
}

function warnBlock(title: string, warnings: ElectricalWarning[]): string[] {
  const L = [`### ${title}`];
  if (warnings.length === 0) L.push("_No warnings._");
  else for (const w of sortWarnings(warnings)) L.push(`- **${w.severity.toUpperCase()}**: ${w.message}`);
  L.push("");
  return L;
}

// ---------- 1. electrical_budget_report.md ----------

export function exportElectricalBudgetReport(deps: ElectricalDeps): string {
  const { budget, usb, regulator, battery, i2c, adc, led } = computeAll(deps);
  const L: string[] = [];
  L.push("# Bloomii Electrical Budget Report");
  L.push("");
  L.push(`> ${ELECTRICAL_DISCLAIMER}`);
  L.push("");

  L.push("## Power budget");
  L.push(`- Rail: **${budget.railName}** @ ${budget.voltage} V`);
  L.push(`- Total active: ${budget.totalActiveCurrentMa} mA · Total peak: ${budget.totalPeakCurrentMa} mA · Est. average: ${budget.totalEstimatedAverageCurrentMa} mA`);
  L.push(`- Recommended regulator ≥ ${budget.recommendedRegulatorCurrentMa} mA · Assumed rating ${budget.ratedRegulatorCurrentMa} mA · Margin ${budget.marginPercent}%`);
  L.push("");
  L.push("| Consumer | V | Active mA | Peak mA | Sleep mA | Duty % | Confidence |");
  L.push("| --- | --- | --- | --- | --- | --- | --- |");
  for (const c of budget.consumers) L.push(`| ${c.name} | ${c.voltage} | ${c.activeCurrentMa} | ${c.peakCurrentMa} | ${c.sleepCurrentMa} | ${c.activeDutyCyclePercent} | ${CONFIDENCE_LABEL[c.confidence]} |`);
  L.push("");
  L.push(...warnBlock("Power budget warnings", budget.warnings));

  L.push("## USB power margin");
  L.push(`- Supply assumption: ${usb.supplyCurrentMa} mA · Device peak: ${usb.devicePeakCurrentMa} mA · Margin: ${usb.marginMa} mA (${usb.marginPercent}%)`);
  L.push("");
  L.push(...warnBlock("USB warnings", usb.warnings));

  L.push("## Regulator sizing");
  L.push(`- Type: ${REGULATOR_TYPE_LABEL[regulator.regulatorType]} · Vin ${regulator.inputVoltage} V → Vout ${regulator.outputVoltage} V @ ${regulator.loadCurrentMa} mA`);
  L.push(`- Power dissipation ≈ ${regulator.powerDissipationW} W · Temp rise ≈ ${regulator.estimatedTempRiseC} °C · Junction ≈ ${regulator.estimatedJunctionTempC} °C (ambient ${regulator.ambientTempC} °C)`);
  L.push("");
  L.push(...warnBlock("Regulator warnings", regulator.warnings));

  L.push("## Battery feasibility (optional — USB-first Rev 0.1)");
  L.push(`- Capacity ${battery.batteryCapacityMah} mAh · Effective avg ${battery.effectiveAverageCurrentMa} mA · Runtime ≈ ${battery.estimatedRuntimeDays} days`);
  L.push(`- Conclusion: **${BATTERY_CONCLUSION_LABEL[battery.conclusion]}**`);
  L.push("");
  L.push(...warnBlock("Battery notes", battery.warnings));

  L.push("## I2C pull-ups");
  L.push(`- ${SPEED_MODE_LABEL[i2c.speedMode]} · Pull-up ${i2c.pullupOhms} Ω · Bus cap ${i2c.busCapacitancePf} pF → rise ≈ ${i2c.estimatedRiseTimeNs} ns (limit ${i2c.maxRiseTimeNs} ns)`);
  L.push("");
  L.push(...warnBlock("I2C warnings", i2c.warnings));

  L.push("## Soil ADC / RC filter");
  L.push(`- ${adc.inputName}: ${adc.adcResolutionBits}-bit, Vref ${adc.adcReferenceVoltage} V, input ${adc.expectedMinVoltage}–${adc.expectedMaxVoltage} V → counts ${adc.minCount}–${adc.maxCount}/${adc.adcCountMax}`);
  L.push(`- RC τ ≈ ${adc.rcTimeConstantMs} ms · settling ≈ ${adc.recommendedSettlingTimeMs} ms`);
  L.push("");
  L.push(...warnBlock("ADC warnings", adc.warnings));

  L.push("## Status LED resistor");
  L.push(`- ${led.supplyVoltage} V, Vf ${led.ledForwardVoltage} V, target ${led.targetCurrentMa} mA → R ${led.calculatedResistorOhms} Ω (nearest ${led.nearestStandardOhms} Ω, actual ${led.actualCurrentMa} mA, ${led.powerDissipationMw} mW)`);
  L.push("");
  L.push(...warnBlock("LED warnings", led.warnings));

  return L.join("\n");
}

// ---------- 2. power_budget.csv ----------

export function exportPowerBudgetCsv(deps: ElectricalDeps): string {
  const headers = ["Consumer", "Block", "Voltage", "Active mA", "Peak mA", "Sleep mA", "Duty %", "Confidence", "Notes"];
  const rows = deps.consumers.map((c) => [c.name, c.relatedBlockId, c.voltage, c.activeCurrentMa, c.peakCurrentMa, c.sleepCurrentMa, c.activeDutyCyclePercent, CONFIDENCE_LABEL[c.confidence], c.notes]);
  const budget = computePowerBudget(deps.consumers, deps.assumptions, deps.railName, deps.voltage);
  rows.push(["TOTAL", "", "", budget.totalActiveCurrentMa, budget.totalPeakCurrentMa, "", "", "", `avg ${budget.totalEstimatedAverageCurrentMa} mA · rec reg ≥ ${budget.recommendedRegulatorCurrentMa} mA`]);
  return toCsv(headers, rows);
}

// ---------- 3. regulator_sizing_note.md ----------

export function exportRegulatorNote(deps: ElectricalDeps): string {
  const r = computeRegulator(deps.regulatorInput);
  const L: string[] = [];
  L.push("# Regulator Sizing Note");
  L.push("");
  L.push(`> ${ELECTRICAL_DISCLAIMER}`);
  L.push("");
  L.push(`- **Type:** ${REGULATOR_TYPE_LABEL[r.regulatorType]}`);
  L.push(`- **Vin → Vout:** ${r.inputVoltage} V → ${r.outputVoltage} V @ ${r.loadCurrentMa} mA`);
  L.push(`- **Power dissipation:** ~${r.powerDissipationW} W`);
  L.push(`- **Thermal:** θJA ${r.thermalResistanceCPerW} °C/W → rise ~${r.estimatedTempRiseC} °C → junction ~${r.estimatedJunctionTempC} °C (ambient ${r.ambientTempC} °C)`);
  L.push("");
  L.push(...warnBlock("Warnings", r.warnings));
  L.push("**Placement:** keep the regulator away from the temp/RH sensor — its heat biases readings.");
  return L.join("\n");
}

// ---------- 4. battery_feasibility_note.md ----------

export function exportBatteryNote(deps: ElectricalDeps): string {
  const b = computeBattery(deps.batteryInput);
  const L: string[] = [];
  L.push("# Battery Feasibility Note (optional — USB-first Rev 0.1)");
  L.push("");
  L.push(`> ${ELECTRICAL_DISCLAIMER}`);
  L.push("");
  L.push(`- **Battery:** ${b.batteryCapacityMah} mAh @ ${b.nominalVoltage} V · reg eff ${b.regulatorEfficiencyPercent}%`);
  L.push(`- **Duty:** ${b.wakeActiveSeconds} s active every ${b.telemetryIntervalMinutes} min → effective avg ${b.effectiveAverageCurrentMa} mA`);
  L.push(`- **Runtime:** ~${b.estimatedRuntimeHours} h (~${b.estimatedRuntimeDays} days)`);
  L.push(`- **Conclusion:** ${BATTERY_CONCLUSION_LABEL[b.conclusion]}`);
  L.push("");
  L.push(...warnBlock("Notes", b.warnings));
  return L.join("\n");
}

// ---------- 5. soil_adc_filter_note.md ----------

export function exportAdcNote(deps: ElectricalDeps): string {
  const a = computeAdc(deps.adcInput);
  const L: string[] = [];
  L.push("# Soil ADC / RC Filter Note");
  L.push("");
  L.push(`> ${ELECTRICAL_DISCLAIMER}`);
  L.push("");
  L.push(`- **Input:** ${a.inputName} · ${a.adcResolutionBits}-bit · Vref ${a.adcReferenceVoltage} V`);
  L.push(`- **Range:** ${a.expectedMinVoltage}–${a.expectedMaxVoltage} V → counts ${a.minCount}–${a.maxCount} of ${a.adcCountMax}`);
  L.push(`- **Filter:** R ${a.filterResistanceOhms} Ω + series ${a.seriesResistanceOhms} Ω, C ${a.filterCapacitanceUf} µF → τ ${a.rcTimeConstantMs} ms → settling ~${a.recommendedSettlingTimeMs} ms`);
  L.push("");
  L.push(...warnBlock("Warnings", a.warnings));
  return L.join("\n");
}

// ---------- 6. electrical_assumptions.csv ----------

export function exportAssumptionsCsv(assumptions: ElectricalAssumption[]): string {
  const headers = ["Name", "Category", "Value", "Unit", "Source", "Confidence", "Notes"];
  const rows = assumptions.map((a) => [a.name, a.category, a.value, a.unit, SOURCE_LABEL[a.source], CONFIDENCE_LABEL[a.confidence], a.notes]);
  return toCsv(headers, rows);
}
