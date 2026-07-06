import type { BlockCategory, Zone } from "@/types/schema";

/**
 * Brief Importer — keyword + detection maps.
 *
 * Pure data used by the deterministic rule-based parser. Everything detected is a
 * *candidate* for expert review, never a manufacturing decision.
 */

export type DetectionKind =
  | "power"
  | "mcu"
  | "connectivity"
  | "sensor"
  | "interface"
  | "user"
  | "environment";

/** Confidence tiers for detected keywords. */
export const CONFIDENCE = {
  part: 0.95, // a specific part number (SHT3x, ESP32, BME280…)
  strong: 0.85, // an unambiguous technical token (I2C, Wi-Fi, USB-C…)
  medium: 0.7, // a category noun (temperature, connector…)
  weak: 0.55, // a generic / ambiguous word (analog, label, reset…)
} as const;

export interface KeywordDef {
  key: string;
  label: string;
  kind: DetectionKind;
  /** Lowercase literal phrases; matched with word-ish boundaries. */
  patterns: string[];
  confidence: number;
}

/** Canonical block templates keyed by the block id used across the app. */
export interface BlockSpec {
  id: string;
  name: string;
  category: BlockCategory;
  zone: Zone;
  candidateComponents: string[];
  note: string;
}

export const BLOCK_SPECS: Record<string, BlockSpec> = {
  usb_power: {
    id: "usb_power",
    name: "USB-C Power Input",
    category: "power",
    zone: "power",
    candidateComponents: ["USB-C receptacle (power-only)", "2x 5.1k CC resistors"],
    note: "Add 5.1k CC pull-down resistors so the device signals as a sink. Low-voltage only — no mains.",
  },
  usb_protection: {
    id: "usb_protection",
    name: "USB Input Protection",
    category: "protection",
    zone: "power",
    candidateComponents: ["TVS diode", "PTC fuse", "reverse-polarity FET"],
    note: "TVS + reverse-polarity + resettable fuse on the 5V input.",
  },
  regulator: {
    id: "regulator",
    name: "3.3V Regulator",
    category: "regulation",
    zone: "power",
    candidateComponents: ["3.3V regulator sized for ESP32 Wi-Fi peaks", "Bulk + decoupling caps"],
    note: "Size for ESP32 Wi-Fi current peaks (~500 mA bursts).",
  },
  esp32: {
    id: "esp32",
    name: "ESP32 Module",
    category: "mcu",
    zone: "mcu",
    candidateComponents: ["ESP32-class pre-certified module (WROOM/WROVER)"],
    note: "Prefer a pre-certified module to avoid RF re-certification. Use ADC1 for analog inputs.",
  },
  i2c_pullups: {
    id: "i2c_pullups",
    name: "I2C Pullups",
    category: "passives",
    zone: "sensor",
    candidateComponents: ["2x 4.7k pull-up resistors"],
    note: "Pull-ups to 3V3 required for a reliable I2C bus.",
  },
  temp_humidity: {
    id: "temp_humidity",
    name: "Temperature / Humidity Sensor",
    category: "sensor",
    zone: "sensor",
    candidateComponents: ["SHT3x/SHT4x-class temp/humidity sensor"],
    note: "Needs airflow; protect from condensation/splashes; keep away from MCU/regulator heat.",
  },
  light_sensor: {
    id: "light_sensor",
    name: "Light Sensor",
    category: "sensor",
    zone: "sensor",
    candidateComponents: ["BH1750/VEML7700-class light sensor"],
    note: "Needs an optical window; may saturate in direct sun; treat as context, not PAR.",
  },
  soil_connector: {
    id: "soil_connector",
    name: "Soil Probe Connector",
    category: "connector",
    zone: "soil",
    candidateComponents: ["3-pin or 4-pin waterproof soil probe connector"],
    note: "Waterproof connector + strain relief; power the probe only during measurement.",
  },
  soil_protection: {
    id: "soil_protection",
    name: "Soil Analog Protection / Filter",
    category: "analog_frontend",
    zone: "soil",
    candidateComponents: ["ESD/protection for external soil line", "Series R + RC filter"],
    note: "Never wire the probe straight to the ADC — add series R + RC low-pass + ESD clamp.",
  },
  battery_sense: {
    id: "battery_sense",
    name: "Optional Battery Sense Footprint",
    category: "optional_future",
    zone: "power",
    candidateComponents: ["Resistor divider (DNP by default)"],
    note: "Optional resistor-divider battery-voltage sense to an ADC1 pin. No charger in Rev 0.1.",
  },
  status_led: {
    id: "status_led",
    name: "Status LED",
    category: "user_output",
    zone: "mcu",
    candidateComponents: ["Status LED", "Current-limiting resistor"],
    note: "Single status LED via series resistor for online/offline state.",
  },
  button: {
    id: "button",
    name: "Pair / Reset Button",
    category: "user_input",
    zone: "mcu",
    candidateComponents: ["Tactile switch", "10k pull resistor"],
    note: "Momentary pair/reset button; needs a pull resistor; long-press = factory reset.",
  },
  debug_header: {
    id: "debug_header",
    name: "Programming / Debug Header",
    category: "debug",
    zone: "debug",
    candidateComponents: ["6-pin 2.54mm debug header"],
    note: "UART programming + serial-log header for pilot bring-up.",
  },
  test_points: {
    id: "test_points",
    name: "Test Point Bank",
    category: "test",
    zone: "debug",
    candidateComponents: ["Test pads / loops"],
    note: "Exposed pads for the key rails and signals during bring-up.",
  },
  antenna_note: {
    id: "antenna_note",
    name: "Antenna Keepout Note",
    category: "note",
    zone: "mcu",
    candidateComponents: [],
    note: "Keep the ESP32 antenna clear of copper, metal, cables and wet surfaces.",
  },
  enclosure_notes: {
    id: "enclosure_notes",
    name: "Enclosure / Mechanical Notes",
    category: "note",
    zone: "mechanical",
    candidateComponents: [],
    note: "IP54+ target, UV-tolerant, cable strain relief, condensation management.",
  },
};

/**
 * All detectable keywords. `key` is stable (used for detection ids + rule wiring).
 */
export const KEYWORD_DEFS: KeywordDef[] = [
  // ---------- power ----------
  { key: "usb_c", label: "USB-C", kind: "power", confidence: CONFIDENCE.strong, patterns: ["usb-c", "usb c", "usb type-c", "usb type c", "type-c"] },
  { key: "usb", label: "USB", kind: "power", confidence: CONFIDENCE.medium, patterns: ["usb"] },
  { key: "rechargeable_battery", label: "Rechargeable battery", kind: "power", confidence: CONFIDENCE.strong, patterns: ["rechargeable", "li-ion", "lipo", "lithium"] },
  { key: "battery", label: "Battery", kind: "power", confidence: CONFIDENCE.medium, patterns: ["battery", "batteries"] },
  { key: "solar", label: "Solar", kind: "power", confidence: CONFIDENCE.strong, patterns: ["solar", "photovoltaic", "pv panel"] },
  { key: "regulator", label: "Voltage regulator", kind: "power", confidence: CONFIDENCE.medium, patterns: ["regulator", "ldo", "buck converter", "voltage regulation"] },
  { key: "v3v3", label: "3.3V rail", kind: "power", confidence: CONFIDENCE.strong, patterns: ["3.3v", "3v3", "3.3 v"] },
  { key: "v5", label: "5V rail", kind: "power", confidence: CONFIDENCE.strong, patterns: ["5v", "5 v"] },
  { key: "power_status", label: "Power status", kind: "power", confidence: CONFIDENCE.medium, patterns: ["power status", "power indicator", "power led"] },
  { key: "battery_sense", label: "Battery sense", kind: "power", confidence: CONFIDENCE.strong, patterns: ["battery sense", "battery monitor", "battery voltage", "vbat", "fuel gauge"] },

  // ---------- mcu / connectivity ----------
  { key: "esp32", label: "ESP32", kind: "mcu", confidence: CONFIDENCE.part, patterns: ["esp32", "esp-32", "esp 32"] },
  { key: "wifi", label: "Wi-Fi", kind: "connectivity", confidence: CONFIDENCE.strong, patterns: ["wi-fi", "wifi", "wireless lan", "wlan", "802.11"] },
  { key: "ble", label: "BLE", kind: "connectivity", confidence: CONFIDENCE.strong, patterns: ["ble", "bluetooth low energy"] },
  { key: "bluetooth", label: "Bluetooth", kind: "connectivity", confidence: CONFIDENCE.medium, patterns: ["bluetooth"] },
  { key: "lora", label: "LoRa", kind: "connectivity", confidence: CONFIDENCE.strong, patterns: ["lora", "lorawan"] },
  { key: "thread", label: "Thread", kind: "connectivity", confidence: CONFIDENCE.medium, patterns: ["thread mesh", "openthread"] },
  { key: "zigbee", label: "Zigbee", kind: "connectivity", confidence: CONFIDENCE.strong, patterns: ["zigbee"] },
  { key: "gateway", label: "Gateway", kind: "connectivity", confidence: CONFIDENCE.medium, patterns: ["gateway", "hub device", "base station"] },
  { key: "cellular", label: "Cellular", kind: "connectivity", confidence: CONFIDENCE.strong, patterns: ["cellular", "lte", "nb-iot", "4g", "gsm"] },
  { key: "rssi", label: "RSSI", kind: "connectivity", confidence: CONFIDENCE.strong, patterns: ["rssi", "signal strength"] },
  { key: "antenna", label: "Antenna", kind: "mcu", confidence: CONFIDENCE.medium, patterns: ["antenna", "antennae"] },

  // ---------- sensors ----------
  { key: "temp_rh", label: "Temp/RH", kind: "sensor", confidence: CONFIDENCE.strong, patterns: ["temp/rh", "temp / rh", "temperature and humidity", "temperature/humidity", "temperature & humidity", "temp and humidity"] },
  { key: "temperature", label: "Temperature", kind: "sensor", confidence: CONFIDENCE.medium, patterns: ["temperature"] },
  { key: "humidity", label: "Humidity", kind: "sensor", confidence: CONFIDENCE.medium, patterns: ["humidity", "relative humidity"] },
  { key: "sht3x", label: "SHT3x", kind: "sensor", confidence: CONFIDENCE.part, patterns: ["sht3x", "sht31", "sht35"] },
  { key: "sht4x", label: "SHT4x", kind: "sensor", confidence: CONFIDENCE.part, patterns: ["sht4x", "sht40", "sht41", "sht45"] },
  { key: "aht20", label: "AHT20", kind: "sensor", confidence: CONFIDENCE.part, patterns: ["aht20", "aht21"] },
  { key: "bme280", label: "BME280", kind: "sensor", confidence: CONFIDENCE.part, patterns: ["bme280", "bmp280"] },
  { key: "soil_moisture", label: "Soil moisture", kind: "sensor", confidence: CONFIDENCE.strong, patterns: ["soil moisture", "soil-moisture", "soil probe", "soil sensor", "soil reading"] },
  { key: "capacitive_probe", label: "Capacitive probe", kind: "sensor", confidence: CONFIDENCE.strong, patterns: ["capacitive"] },
  { key: "resistive_probe", label: "Resistive probe", kind: "sensor", confidence: CONFIDENCE.strong, patterns: ["resistive probe", "resistive soil"] },
  { key: "light", label: "Light sensor", kind: "sensor", confidence: CONFIDENCE.medium, patterns: ["light sensor", "ambient light", "illuminance"] },
  { key: "lux", label: "Lux", kind: "sensor", confidence: CONFIDENCE.strong, patterns: ["lux"] },
  { key: "bh1750", label: "BH1750", kind: "sensor", confidence: CONFIDENCE.part, patterns: ["bh1750"] },
  { key: "veml7700", label: "VEML7700", kind: "sensor", confidence: CONFIDENCE.part, patterns: ["veml7700", "veml6030"] },
  { key: "par", label: "PAR", kind: "sensor", confidence: CONFIDENCE.strong, patterns: ["par sensor", "photosynthetically"] },
  { key: "ph", label: "pH", kind: "sensor", confidence: CONFIDENCE.strong, patterns: ["ph sensor", "ph probe", "ph measurement", "ph reading"] },
  { key: "ec", label: "EC", kind: "sensor", confidence: CONFIDENCE.strong, patterns: ["ec sensor", "ec probe", "electrical conductivity"] },
  { key: "co2", label: "CO₂", kind: "sensor", confidence: CONFIDENCE.strong, patterns: ["co2", "co₂", "carbon dioxide"] },
  { key: "camera", label: "Camera", kind: "sensor", confidence: CONFIDENCE.strong, patterns: ["camera", "image sensor", "ov2640"] },

  // ---------- interfaces ----------
  { key: "i2c", label: "I2C", kind: "interface", confidence: CONFIDENCE.strong, patterns: ["i2c", "i²c", "iic"] },
  { key: "spi", label: "SPI", kind: "interface", confidence: CONFIDENCE.strong, patterns: ["spi"] },
  { key: "uart", label: "UART", kind: "interface", confidence: CONFIDENCE.strong, patterns: ["uart", "usart", "serial port"] },
  { key: "adc", label: "ADC", kind: "interface", confidence: CONFIDENCE.strong, patterns: ["adc", "analog to digital", "analog-to-digital"] },
  { key: "analog", label: "Analog", kind: "interface", confidence: CONFIDENCE.weak, patterns: ["analog", "analogue"] },
  { key: "gpio", label: "GPIO", kind: "interface", confidence: CONFIDENCE.strong, patterns: ["gpio"] },
  { key: "connector", label: "Connector", kind: "interface", confidence: CONFIDENCE.weak, patterns: ["connector"] },
  { key: "debug_header", label: "Debug header", kind: "interface", confidence: CONFIDENCE.strong, patterns: ["debug header", "debug port", "swd", "jtag"] },
  { key: "programming_header", label: "Programming header", kind: "interface", confidence: CONFIDENCE.strong, patterns: ["programming header", "program header", "flashing header"] },
  { key: "test_point", label: "Test point", kind: "interface", confidence: CONFIDENCE.strong, patterns: ["test point", "test pad", "testpoint"] },

  // ---------- user interaction ----------
  { key: "led", label: "LED", kind: "user", confidence: CONFIDENCE.medium, patterns: ["led", "status light", "indicator light"] },
  { key: "button", label: "Button", kind: "user", confidence: CONFIDENCE.medium, patterns: ["button", "push button", "tactile switch"] },
  { key: "reset", label: "Reset", kind: "user", confidence: CONFIDENCE.weak, patterns: ["reset"] },
  { key: "pairing", label: "Pairing", kind: "user", confidence: CONFIDENCE.medium, patterns: ["pairing", "pair mode", "provisioning"] },
  { key: "qr", label: "QR code", kind: "user", confidence: CONFIDENCE.medium, patterns: ["qr code", "qr label"] },
  { key: "label", label: "Label", kind: "user", confidence: CONFIDENCE.weak, patterns: ["label"] },

  // ---------- environment ----------
  { key: "greenhouse", label: "Greenhouse", kind: "environment", confidence: CONFIDENCE.strong, patterns: ["greenhouse", "glasshouse", "polytunnel"] },
  { key: "env_humidity", label: "High humidity", kind: "environment", confidence: CONFIDENCE.medium, patterns: ["humid", "humidity"] },
  { key: "condensation", label: "Condensation", kind: "environment", confidence: CONFIDENCE.strong, patterns: ["condensation", "condensing"] },
  { key: "splashes", label: "Splashes", kind: "environment", confidence: CONFIDENCE.strong, patterns: ["splash", "splashes", "water spray", "droplets"] },
  { key: "sunlight", label: "Sunlight", kind: "environment", confidence: CONFIDENCE.medium, patterns: ["sunlight", "direct sun", "full sun", "solar glare"] },
  { key: "dust", label: "Dust", kind: "environment", confidence: CONFIDENCE.medium, patterns: ["dust", "dusty"] },
  { key: "insects", label: "Insects", kind: "environment", confidence: CONFIDENCE.medium, patterns: ["insect", "insects", "pests"] },
  { key: "weak_wifi", label: "Weak Wi-Fi", kind: "environment", confidence: CONFIDENCE.strong, patterns: ["weak wi-fi", "weak wifi", "poor wifi", "poor signal", "spotty wifi", "unreliable wifi"] },
  { key: "outdoor", label: "Outdoor", kind: "environment", confidence: CONFIDENCE.medium, patterns: ["outdoor", "outside"] },
  { key: "uv", label: "UV exposure", kind: "environment", confidence: CONFIDENCE.strong, patterns: ["ultraviolet", "uv exposure", "uv light", "uv-resistant", "uv resistant"] },
  { key: "temp_swings", label: "Temperature swings", kind: "environment", confidence: CONFIDENCE.strong, patterns: ["temperature swing", "temp swing", "temperature fluctuation", "thermal cycling"] },
];

export interface ExclusionTarget {
  key: string;
  label: string;
  patterns: string[];
}

/** Things that a brief may explicitly exclude / rule out. */
export const EXCLUSION_TARGETS: ExclusionTarget[] = [
  { key: "camera", label: "Camera", patterns: ["camera", "image sensor"] },
  { key: "ph", label: "pH sensor", patterns: ["ph sensor", "ph probe", "ph"] },
  { key: "ec", label: "EC sensor", patterns: ["ec sensor", "ec probe", "electrical conductivity", "ec"] },
  { key: "co2", label: "CO₂ sensor", patterns: ["co2", "co₂", "carbon dioxide"] },
  { key: "automation", label: "Automation / actuators", patterns: ["automation", "actuator", "actuators"] },
  { key: "valve", label: "Valves", patterns: ["valve", "valves"] },
  { key: "fan", label: "Fans", patterns: ["fan", "fans"] },
  { key: "relay", label: "Relays", patterns: ["relay", "relays"] },
  { key: "mains", label: "Mains voltage", patterns: ["mains voltage", "mains", "ac mains", "line voltage"] },
  { key: "grow_light", label: "Grow lights", patterns: ["grow light", "grow lights", "growlight"] },
  { key: "wireless_pods", label: "Wireless smart pods", patterns: ["wireless pod", "wireless pods", "smart pod", "smart pods"] },
  { key: "gateway", label: "Gateway", patterns: ["gateway", "hub device"] },
  { key: "battery_first", label: "Battery-first design", patterns: ["battery-first", "battery first"] },
];

/** Negation cues that flip a nearby noun into an exclusion. */
export const NEGATION_CUES = [
  "no ",
  "not ",
  "without",
  "exclude",
  "excluding",
  "excluded",
  "avoid",
  "omit",
  "skip",
  "drop",
  "out of scope",
  "leave out",
  "leaving out",
  "won't",
  "will not",
  "don't",
  "do not",
  "no need for",
  "rule out",
  "ruled out",
];
