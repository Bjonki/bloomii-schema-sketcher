export * from "./electricalTypes";
export {
  buildDefaultAssumptions,
  buildDefaultConsumers,
  buildDefaultRegulatorInput,
  buildDefaultBatteryInput,
  buildDefaultI2cInput,
  buildDefaultAdcInput,
  buildDefaultLedInput,
  DEFAULT_RAIL_NAME,
  DEFAULT_RAIL_VOLTAGE,
} from "./defaultElectricalAssumptions";
export {
  type FirmwareIntervals,
  assumptionValue,
  consumerAverageMa,
  computePowerBudget,
  computeUsbMargin,
  samplingImpact,
} from "./powerBudgetCalculator";
export { computeRegulator } from "./regulatorCalculator";
export { computeBattery } from "./batteryCalculator";
export { computeI2c } from "./i2cCalculator";
export { computeAdc } from "./adcCalculator";
export { computeLed } from "./ledCalculator";
export {
  type ElectricalDeps,
  type ElectricalReadiness,
  computeAll,
  collectAllWarnings,
  computeElectricalReadiness,
  exportElectricalBudgetReport,
  exportPowerBudgetCsv,
  exportRegulatorNote,
  exportBatteryNote,
  exportAdcNote,
  exportAssumptionsCsv,
} from "./exportElectricalBudget";
