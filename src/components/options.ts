import type {
  BlockCategory,
  BlockStatus,
  DecisionStatus,
  Priority,
  RiskLevel,
  SignalClass,
  Zone,
} from "@/types/schema";

export const CATEGORY_OPTIONS: { value: BlockCategory; label: string }[] = [
  { value: "power", label: "Power" },
  { value: "protection", label: "Protection" },
  { value: "regulation", label: "Regulation" },
  { value: "mcu", label: "MCU" },
  { value: "passives", label: "Passives" },
  { value: "sensor", label: "Sensor" },
  { value: "connector", label: "Connector" },
  { value: "analog_frontend", label: "Analog frontend" },
  { value: "user_output", label: "User output" },
  { value: "user_input", label: "User input" },
  { value: "debug", label: "Debug" },
  { value: "test", label: "Test" },
  { value: "optional_future", label: "Optional / future" },
  { value: "note", label: "Note" },
];

export const ZONE_OPTIONS: { value: Zone; label: string }[] = [
  { value: "power", label: "Power Zone" },
  { value: "mcu", label: "MCU / Antenna Zone" },
  { value: "sensor", label: "Sensor Exposure Zone" },
  { value: "soil", label: "Soil Probe / Analog Zone" },
  { value: "debug", label: "Debug Zone" },
  { value: "mechanical", label: "Mechanical Notes" },
];

export const STATUS_OPTIONS: { value: BlockStatus; label: string }[] = [
  { value: "required", label: "Required" },
  { value: "optional", label: "Optional" },
  { value: "deferred", label: "Deferred" },
  { value: "excluded", label: "Excluded" },
];

export const PRIORITY_OPTIONS: { value: Priority; label: string }[] = [
  { value: "must", label: "Must" },
  { value: "should", label: "Should" },
  { value: "could", label: "Could" },
  { value: "future", label: "Future" },
];

export const RISK_OPTIONS: { value: RiskLevel; label: string }[] = [
  { value: "low", label: "Low" },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High" },
  { value: "critical", label: "Critical" },
];

export const SIGNAL_OPTIONS: { value: SignalClass; label: string }[] = [
  { value: "power", label: "Power" },
  { value: "ground", label: "Ground" },
  { value: "i2c", label: "I2C" },
  { value: "analog", label: "Analog" },
  { value: "gpio", label: "GPIO" },
  { value: "uart", label: "UART" },
  { value: "reset", label: "Reset" },
  { value: "boot", label: "Boot" },
  { value: "debug", label: "Debug" },
  { value: "note", label: "Note" },
];

export const RISK_TONE: Record<RiskLevel, "green" | "amber" | "orange" | "red"> = {
  low: "green",
  medium: "amber",
  high: "orange",
  critical: "red",
};

export const STATUS_TONE: Record<BlockStatus, "green" | "blue" | "amber" | "slate"> = {
  required: "green",
  optional: "blue",
  deferred: "amber",
  excluded: "slate",
};

export const DECISION_STATUS_OPTIONS: { value: DecisionStatus; label: string }[] = [
  { value: "open", label: "Open" },
  { value: "recommended_now", label: "Recommended now" },
  { value: "test_soon", label: "Test soon" },
  { value: "defer", label: "Defer" },
  { value: "avoid_for_now", label: "Avoid for now" },
  { value: "decided", label: "Decided" },
];

export const DECISION_TONE: Record<DecisionStatus, "green" | "blue" | "amber" | "orange" | "red" | "slate"> = {
  open: "slate",
  recommended_now: "green",
  test_soon: "blue",
  defer: "amber",
  avoid_for_now: "orange",
  decided: "green",
};
