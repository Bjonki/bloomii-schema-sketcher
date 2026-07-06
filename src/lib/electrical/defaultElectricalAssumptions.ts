import type {
  AdcInput,
  BatteryInput,
  ElectricalAssumption,
  I2cInput,
  LedInput,
  PowerConsumer,
  RegulatorInput,
} from "./electricalTypes";

/**
 * Default Bloomii electrical assumptions.
 *
 * Every value here is a conservative early-design ASSUMPTION for USB-first
 * Rev 0.1 — flagged with source "default" and mostly "low"/"medium" confidence.
 * They must be replaced with datasheet / measured values before PCB layout.
 */

export function buildDefaultAssumptions(): ElectricalAssumption[] {
  return [
    { id: "asm_reg_rated", name: "Regulator rated output current", category: "regulator", value: 600, unit: "mA", source: "default", confidence: "low", notes: "Assumed 3.3V regulator capability — set from the selected regulator datasheet." },
    { id: "asm_power_margin", name: "Power safety margin over peak", category: "power", value: 30, unit: "%", source: "default", confidence: "medium", notes: "Headroom the regulator should have above the worst-case peak current." },
    { id: "asm_usb_supply", name: "USB supply current budget", category: "usb", value: 500, unit: "mA", source: "default", confidence: "medium", notes: "USB 2.0 default port budget; a good charger/cable may allow more, a weak one less." },
    { id: "asm_ambient", name: "Greenhouse ambient temperature (hot day)", category: "environment", value: 40, unit: "\u00b0C", source: "default", confidence: "medium", notes: "Hot-day greenhouse ambient used for thermal headroom checks." },
    { id: "asm_esp32_active", name: "ESP32 active current", category: "power", value: 80, unit: "mA", source: "default", confidence: "low", notes: "Placeholder — verify against the selected module datasheet." },
    { id: "asm_esp32_peak", name: "ESP32 Wi-Fi transmit peak current", category: "power", value: 350, unit: "mA", source: "default", confidence: "low", notes: "Placeholder — Wi-Fi TX bursts can be several hundred mA; confirm from the datasheet." },
    { id: "asm_led_current", name: "Status LED target current", category: "led", value: 2, unit: "mA", source: "default", confidence: "medium", notes: "Subtle indicator target (1\u20133 mA); balance visibility vs power/noise." },
  ];
}

export function buildDefaultConsumers(): PowerConsumer[] {
  return [
    {
      id: "pc_esp32",
      name: "ESP32 module",
      relatedBlockId: "esp32",
      voltage: 3.3,
      activeCurrentMa: 80,
      peakCurrentMa: 350,
      sleepCurrentMa: 5,
      activeDutyCyclePercent: 100,
      notes: "Low confidence until the exact module/datasheet is selected. Verify Wi-Fi transmit behaviour.",
      confidence: "low",
    },
    {
      id: "pc_temp_humidity",
      name: "Temp/RH sensor",
      relatedBlockId: "temp_humidity",
      voltage: 3.3,
      activeCurrentMa: 1,
      peakCurrentMa: 2,
      sleepCurrentMa: 0.01,
      activeDutyCyclePercent: 5,
      notes: "Placeholder low current — exact part required (SHT3x/SHT4x-class).",
      confidence: "medium",
    },
    {
      id: "pc_light",
      name: "Light sensor",
      relatedBlockId: "light_sensor",
      voltage: 3.3,
      activeCurrentMa: 1,
      peakCurrentMa: 1.5,
      sleepCurrentMa: 0.01,
      activeDutyCyclePercent: 5,
      notes: "Placeholder low current (BH1750/VEML7700-class).",
      confidence: "low",
    },
    {
      id: "pc_soil",
      name: "Soil probe",
      relatedBlockId: "soil_connector",
      voltage: 3.3,
      activeCurrentMa: 8,
      peakCurrentMa: 12,
      sleepCurrentMa: 0,
      activeDutyCyclePercent: 2,
      notes: "Placeholder. If probe power is switched, duty cycle is low (measure-only).",
      confidence: "low",
    },
    {
      id: "pc_led",
      name: "Status LED",
      relatedBlockId: "status_led",
      voltage: 3.3,
      activeCurrentMa: 2,
      peakCurrentMa: 3,
      sleepCurrentMa: 0,
      activeDutyCyclePercent: 20,
      notes: "Target 1\u20133 mA subtle indicator. Visibility in sun vs power/noise trade-off.",
      confidence: "medium",
    },
    {
      id: "pc_battery_sense",
      name: "Optional battery-sense divider",
      relatedBlockId: "battery_sense",
      voltage: 3.3,
      activeCurrentMa: 0.05,
      peakCurrentMa: 0.05,
      sleepCurrentMa: 0.05,
      activeDutyCyclePercent: 100,
      notes: "Current depends on divider values. An always-on divider wastes battery — switch or size it high.",
      confidence: "low",
    },
  ];
}

export const DEFAULT_RAIL_NAME = "3V3_LOGIC";
export const DEFAULT_RAIL_VOLTAGE = 3.3;

export function buildDefaultRegulatorInput(): RegulatorInput {
  return {
    id: "reg_default",
    inputVoltage: 5,
    outputVoltage: 3.3,
    loadCurrentMa: 400,
    regulatorType: "linear",
    efficiencyPercent: 90,
    dropoutVoltage: 0.3,
    thermalResistanceCPerW: 50,
    ambientTempC: 40,
  };
}

export function buildDefaultBatteryInput(): BatteryInput {
  return {
    id: "bat_default",
    batteryCapacityMah: 2000,
    nominalVoltage: 3.7,
    regulatorEfficiencyPercent: 85,
    averageActiveCurrentMa: 90,
    sleepCurrentMa: 5,
    wakeActiveSeconds: 10,
    telemetryIntervalMinutes: 15,
  };
}

export function buildDefaultI2cInput(): I2cInput {
  return {
    id: "i2c_default",
    busVoltage: 3.3,
    pullupOhms: 4700,
    busCapacitancePf: 100,
    devicesCount: 2,
    speedMode: "standard_100khz",
  };
}

export function buildDefaultAdcInput(): AdcInput {
  return {
    id: "adc_default",
    inputName: "Soil analog (filtered)",
    adcResolutionBits: 12,
    adcReferenceVoltage: 3.3,
    expectedMinVoltage: 0.2,
    expectedMaxVoltage: 3.0,
    seriesResistanceOhms: 1000,
    filterResistanceOhms: 10000,
    filterCapacitanceUf: 0.1,
    usesAdc2WithWifi: false,
  };
}

export function buildDefaultLedInput(): LedInput {
  return {
    id: "led_default",
    supplyVoltage: 3.3,
    ledForwardVoltage: 2.0,
    targetCurrentMa: 2,
  };
}
