import type { Tone } from "@/components/ui";

/**
 * Electrical Budget Calculator — data model.
 *
 * Engineering sanity-check calculators for early Bloomii hardware design and
 * expert review: power/current budget, regulator sizing + thermal, USB margin,
 * battery feasibility, I2C pull-ups, analog RC filtering + ADC range, and LED
 * resistor.
 *
 * This is NOT a circuit simulator. Every default is an ASSUMPTION, not a fact —
 * verify against datasheets, measurement and a qualified engineer before
 * manufacture.
 */

export const ELECTRICAL_DISCLAIMER =
  "Engineering assumption + sanity-check calculators — NOT a circuit simulator. Defaults are assumptions to be verified against datasheets, measurement and a qualified engineer, not facts.";

// ---------- enums ----------

export type WarningSeverity = "info" | "warning" | "critical";

export interface ElectricalWarning {
  id: string;
  severity: WarningSeverity;
  code: string;
  message: string;
}

export const ASSUMPTION_CATEGORIES = [
  "power",
  "regulator",
  "usb",
  "battery",
  "i2c",
  "adc",
  "led",
  "thermal",
  "environment",
] as const;
export type AssumptionCategory = (typeof ASSUMPTION_CATEGORIES)[number];

export const SOURCES = ["default", "user", "datasheet", "expert", "measured"] as const;
export type Source = (typeof SOURCES)[number];

export const CONFIDENCES = ["low", "medium", "high", "verified"] as const;
export type Confidence = (typeof CONFIDENCES)[number];

export const REGULATOR_TYPES = ["linear", "buck", "unknown"] as const;
export type RegulatorType = (typeof REGULATOR_TYPES)[number];

export const BATTERY_CONCLUSIONS = ["feasible", "marginal", "not_feasible", "needs_testing"] as const;
export type BatteryConclusion = (typeof BATTERY_CONCLUSIONS)[number];

export const SPEED_MODES = ["standard_100khz", "fast_400khz"] as const;
export type SpeedMode = (typeof SPEED_MODES)[number];

// ---------- entities ----------

export interface ElectricalAssumption {
  id: string;
  name: string;
  category: AssumptionCategory;
  value: number;
  unit: string;
  source: Source;
  confidence: Confidence;
  notes: string;
}

export interface PowerConsumer {
  id: string;
  name: string;
  relatedBlockId: string;
  voltage: number;
  activeCurrentMa: number;
  peakCurrentMa: number;
  sleepCurrentMa: number;
  activeDutyCyclePercent: number;
  notes: string;
  confidence: Confidence;
}

export interface PowerBudget {
  id: string;
  railName: string;
  voltage: number;
  consumers: PowerConsumer[];
  totalActiveCurrentMa: number;
  totalPeakCurrentMa: number;
  totalEstimatedAverageCurrentMa: number;
  recommendedRegulatorCurrentMa: number;
  ratedRegulatorCurrentMa: number;
  marginPercent: number;
  warnings: ElectricalWarning[];
}

export interface UsbMargin {
  supplyCurrentMa: number;
  devicePeakCurrentMa: number;
  marginMa: number;
  marginPercent: number;
  warnings: ElectricalWarning[];
}

// ---------- regulator ----------

export interface RegulatorInput {
  id: string;
  inputVoltage: number;
  outputVoltage: number;
  loadCurrentMa: number;
  regulatorType: RegulatorType;
  efficiencyPercent: number;
  dropoutVoltage: number;
  thermalResistanceCPerW: number;
  ambientTempC: number;
}

export interface RegulatorScenario extends RegulatorInput {
  powerDissipationW: number;
  estimatedTempRiseC: number;
  estimatedJunctionTempC: number;
  warnings: ElectricalWarning[];
}

// ---------- battery ----------

export interface BatteryInput {
  id: string;
  batteryCapacityMah: number;
  nominalVoltage: number;
  regulatorEfficiencyPercent: number;
  averageActiveCurrentMa: number;
  sleepCurrentMa: number;
  wakeActiveSeconds: number;
  telemetryIntervalMinutes: number;
}

export interface BatteryScenario extends BatteryInput {
  effectiveAverageCurrentMa: number;
  estimatedRuntimeHours: number;
  estimatedRuntimeDays: number;
  conclusion: BatteryConclusion;
  warnings: ElectricalWarning[];
}

// ---------- i2c ----------

export interface I2cInput {
  id: string;
  busVoltage: number;
  pullupOhms: number;
  busCapacitancePf: number;
  devicesCount: number;
  speedMode: SpeedMode;
}

export interface I2CPullupScenario extends I2cInput {
  estimatedRiseTimeNs: number;
  maxRiseTimeNs: number;
  minPullupOhms: number;
  warnings: ElectricalWarning[];
}

// ---------- adc ----------

export interface AdcInput {
  id: string;
  inputName: string;
  adcResolutionBits: number;
  adcReferenceVoltage: number;
  expectedMinVoltage: number;
  expectedMaxVoltage: number;
  seriesResistanceOhms: number;
  filterResistanceOhms: number;
  filterCapacitanceUf: number;
  usesAdc2WithWifi: boolean;
}

export interface AdcScenario extends AdcInput {
  adcCountMax: number;
  minCount: number;
  maxCount: number;
  rcTimeConstantMs: number;
  recommendedSettlingTimeMs: number;
  warnings: ElectricalWarning[];
}

// ---------- led ----------

export interface LedInput {
  id: string;
  supplyVoltage: number;
  ledForwardVoltage: number;
  targetCurrentMa: number;
}

export interface LedScenario extends LedInput {
  calculatedResistorOhms: number;
  nearestStandardOhms: number;
  actualCurrentMa: number;
  powerDissipationMw: number;
  warnings: ElectricalWarning[];
}

// ---------- sampling impact ----------

export interface SamplingImpact {
  tempHumidityMin: number;
  soilMin: number;
  lightMin: number;
  heartbeatMin: number;
  fastestIntervalMin: number;
  notes: string[];
}

// ---------- label maps ----------

export const SOURCE_LABEL: Record<Source, string> = {
  default: "Default (assumption)",
  user: "User",
  datasheet: "Datasheet",
  expert: "Expert",
  measured: "Measured",
};

export const CONFIDENCE_LABEL: Record<Confidence, string> = {
  low: "Low",
  medium: "Medium",
  high: "High",
  verified: "Verified",
};

export const CONFIDENCE_TONE: Record<Confidence, Tone> = {
  low: "red",
  medium: "amber",
  high: "blue",
  verified: "green",
};

export const REGULATOR_TYPE_LABEL: Record<RegulatorType, string> = {
  linear: "Linear / LDO",
  buck: "Buck (switching)",
  unknown: "Unknown",
};

export const BATTERY_CONCLUSION_LABEL: Record<BatteryConclusion, string> = {
  feasible: "Feasible (with caveats)",
  marginal: "Marginal",
  not_feasible: "Not feasible",
  needs_testing: "Needs testing",
};

export const BATTERY_CONCLUSION_TONE: Record<BatteryConclusion, Tone> = {
  feasible: "green",
  marginal: "amber",
  not_feasible: "red",
  needs_testing: "blue",
};

export const SPEED_MODE_LABEL: Record<SpeedMode, string> = {
  standard_100khz: "Standard (100 kHz)",
  fast_400khz: "Fast (400 kHz)",
};

export const WARNING_TONE: Record<WarningSeverity, Tone> = {
  info: "blue",
  warning: "amber",
  critical: "red",
};

// ---------- numeric helpers ----------

/** Round to n decimals without false precision. */
export function round(value: number, decimals = 1): number {
  const f = 10 ** decimals;
  return Math.round(value * f) / f;
}

/** Round to at most n significant figures. */
export function sig(value: number, figures = 2): number {
  if (value === 0) return 0;
  const d = Math.ceil(Math.log10(Math.abs(value)));
  const power = figures - d;
  const mag = 10 ** power;
  return Math.round(value * mag) / mag;
}

export function severityRank(s: WarningSeverity): number {
  return s === "critical" ? 0 : s === "warning" ? 1 : 2;
}

/** Sort warnings critical → info. */
export function sortWarnings(warnings: ElectricalWarning[]): ElectricalWarning[] {
  return [...warnings].sort((a, b) => severityRank(a.severity) - severityRank(b.severity));
}
