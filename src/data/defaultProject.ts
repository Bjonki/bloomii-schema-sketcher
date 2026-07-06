import type {
  Block,
  BlockCategory,
  Component,
  ElectricalType,
  LayoutConstraint,
  Net,
  PinMapItem,
  Port,
  PortDirection,
  PortSide,
  PowerRail,
  Priority,
  Project,
  Risk,
  ReviewQuestion,
  RiskLevel,
  SignalClass,
  TestPoint,
  Zone,
} from "@/types/schema";
import { SCHEMA_VERSION } from "@/types/schema";
import { buildDefaultDecisions } from "./decisions";

/**
 * Default Bloomii-for-Greenhouses MVP project generator.
 *
 * A complete, deterministic architecture sketch built from the Bloomii hardware
 * brief. Everything here is an expert-review draft — not manufacturing-ready.
 */

// ---------- tiny builders ----------

function port(
  id: string,
  label: string,
  direction: PortDirection,
  electricalType: ElectricalType,
  side: PortSide,
  extra: Partial<Port> = {},
): Port {
  return { id, name: id, label, direction, electricalType, side, ...extra };
}

function block(
  id: string,
  name: string,
  category: BlockCategory,
  zone: Zone,
  x: number,
  y: number,
  width: number,
  height: number,
  ports: Port[],
  opts: {
    status?: Block["status"];
    priority?: Priority;
    riskLevel?: RiskLevel;
    description?: string;
    notes?: string;
    candidateComponents?: string[];
    layoutHints?: string[];
    schematicHints?: string[];
    validationTags?: string[];
  } = {},
): Block {
  return {
    id,
    name,
    category,
    description: opts.description,
    status: opts.status ?? "required",
    priority: opts.priority ?? "must",
    zone,
    x,
    y,
    width,
    height,
    ports,
    candidateComponents: opts.candidateComponents ?? [],
    notes: opts.notes,
    riskLevel: opts.riskLevel ?? "low",
    layoutHints: opts.layoutHints ?? [],
    schematicHints: opts.schematicHints ?? [],
    validationTags: opts.validationTags ?? [],
  };
}

function net(
  id: string,
  name: string,
  signalClass: SignalClass,
  source: [string, string],
  targets: [string, string][],
  extra: Partial<Net> = {},
): Net {
  return {
    id,
    name,
    signalClass,
    sourceBlockId: source[0],
    sourcePortId: source[1],
    targetBlockIds: targets.map((t) => t[0]),
    targetPortIds: targets.map((t) => t[1]),
    riskFlags: [],
    ...extra,
  };
}

// ---------- blocks ----------

function buildBlocks(): Block[] {
  return [
    block(
      "usb_power",
      "USB-C Power Input",
      "power",
      "power",
      60,
      100,
      160,
      110,
      [
        port("VBUS_5V", "VBUS 5V", "power", "power", "right", { voltage: "5V" }),
        port("GND", "GND", "power", "ground", "right"),
        port("CC1", "CC1", "passive", "digital", "right"),
        port("CC2", "CC2", "passive", "digital", "right"),
      ],
      {
        description: "USB-C receptacle providing 5V VBUS.",
        notes: "Add 5.1k CC pull-down resistors so the device signals as a sink. Low-voltage only — no mains.",
        candidateComponents: ["USB-C receptacle (power-only)", "2x 5.1k CC resistors"],
        schematicHints: ["CC1/CC2 to 5.1k to GND"],
        validationTags: ["usb_cc"],
      },
    ),
    block(
      "usb_protection",
      "USB Input Protection",
      "protection",
      "power",
      260,
      100,
      170,
      110,
      [
        port("VBUS_IN", "VBUS_IN", "input", "power", "left", { voltage: "5V" }),
        port("GND", "GND", "power", "ground", "left"),
        port("VBUS_OUT", "5V_PROT", "output", "power", "right", { voltage: "5V" }),
      ],
      {
        description: "TVS, reverse-polarity and over-current protection on the 5V input.",
        notes: "TVS diode + reverse-polarity FET + resettable PTC fuse.",
        candidateComponents: ["TVS diode", "PTC fuse", "P-channel MOSFET"],
      },
    ),
    block(
      "regulator",
      "3.3V Regulator",
      "regulation",
      "power",
      470,
      100,
      160,
      120,
      [
        port("VIN", "VIN 5V", "input", "power", "left", { voltage: "5V" }),
        port("EN", "EN", "input", "gpio", "left", { notes: "Optional enable." }),
        port("VOUT_3V3", "3V3", "output", "power", "right", { voltage: "3.3V" }),
        port("GND", "GND", "power", "ground", "bottom"),
      ],
      {
        riskLevel: "medium",
        description: "LDO/buck stepping 5V down to the 3.3V logic rail.",
        notes: "Size for ESP32 Wi-Fi current peaks (~500 mA bursts). Add bulk + decoupling caps.",
        candidateComponents: ["3.3V regulator sized for ESP32 Wi-Fi peaks", "Bulk + decoupling caps"],
        validationTags: ["reg_peak"],
      },
    ),
    block(
      "esp32",
      "ESP32 Module",
      "mcu",
      "mcu",
      470,
      320,
      200,
      250,
      [
        port("3V3", "3V3", "power", "power", "left", { voltage: "3.3V" }),
        port("GND", "GND", "power", "ground", "left"),
        port("EN", "EN", "input", "reset", "left"),
        port("BOOT", "IO0/BOOT", "bidirectional", "boot", "left"),
        port("TX", "TX", "output", "uart", "left"),
        port("RX", "RX", "input", "uart", "left"),
        port("SDA", "SDA", "bidirectional", "i2c", "right"),
        port("SCL", "SCL", "output", "i2c", "right"),
        port("ADC_SOIL", "ADC_SOIL", "input", "analog", "right", { notes: "ADC1 pin only." }),
        port("GPIO_LED", "GPIO_LED", "output", "gpio", "right"),
        port("GPIO_BTN", "GPIO_BTN", "input", "gpio", "right"),
        port("ADC_VBAT", "ADC_VBAT", "input", "analog", "right", { notes: "Optional battery sense (ADC1)." }),
      ],
      {
        riskLevel: "high",
        description: "Pre-certified ESP32-class Wi-Fi/BLE module — compute + telemetry.",
        notes:
          "Keep antenna keepout clear of copper, enclosure metal, cables and wet surfaces. Use ADC1 for the soil input (ADC2 is unusable while Wi-Fi is active). RSSI is firmware-only.",
        candidateComponents: ["ESP32-class pre-certified module (WROOM/WROVER)"],
        layoutHints: ["Antenna keepout: no copper/metal/cables under or beside the antenna"],
        schematicHints: ["EN + IO0 boot straps; 10k + cap on EN"],
        validationTags: ["antenna_keepout"],
      },
    ),
    block(
      "i2c_pullups",
      "I2C Pullups",
      "passives",
      "sensor",
      710,
      260,
      120,
      100,
      [
        port("SDA", "SDA", "passive", "i2c", "left"),
        port("SCL", "SCL", "passive", "i2c", "left"),
        port("V3V3", "3V3", "input", "power", "right", { voltage: "3.3V" }),
      ],
      {
        description: "4.7k pull-up resistors to 3V3 on the shared I2C bus.",
        notes: "Pull-ups required for reliable I2C.",
        candidateComponents: ["2x 4.7k pull-up resistors"],
        validationTags: ["i2c_pullups"],
      },
    ),
    block(
      "temp_humidity",
      "Temperature / Humidity Sensor",
      "sensor",
      "sensor",
      900,
      230,
      180,
      110,
      [
        port("VDD", "VDD", "power", "power", "left", { voltage: "3.3V" }),
        port("GND", "GND", "power", "ground", "left"),
        port("SDA", "SDA", "bidirectional", "i2c", "left"),
        port("SCL", "SCL", "input", "i2c", "left"),
      ],
      {
        riskLevel: "high",
        description: "SHT3x/SHT4x-class I2C temperature + humidity sensor.",
        notes: "Needs airflow; keep away from MCU/regulator heat; protect from condensation and splashes.",
        candidateComponents: ["SHT3x/SHT4x-class temp/humidity sensor"],
        layoutHints: ["Away from regulator/MCU heat", "Vented, splash-protected exposure"],
        validationTags: ["temp_airflow", "temp_zone"],
      },
    ),
    block(
      "light_sensor",
      "Light Sensor",
      "sensor",
      "sensor",
      900,
      380,
      180,
      110,
      [
        port("VCC", "VCC", "power", "power", "left", { voltage: "3.3V" }),
        port("GND", "GND", "power", "ground", "left"),
        port("SDA", "SDA", "bidirectional", "i2c", "left"),
        port("SCL", "SCL", "input", "i2c", "left"),
      ],
      {
        status: "optional",
        priority: "should",
        riskLevel: "medium",
        description: "BH1750/VEML7700-class I2C ambient light sensor.",
        notes: "Needs an optical window/exposure; may saturate in direct sun; treat as context, not PAR.",
        candidateComponents: ["BH1750/VEML7700-class light sensor"],
        layoutHints: ["Optical window / exposure required"],
        validationTags: ["light_optical"],
      },
    ),
    block(
      "soil_connector",
      "Soil Probe Connector",
      "connector",
      "soil",
      1130,
      540,
      180,
      140,
      [
        port("PROBE_PWR", "PROBE_PWR", "power", "power", "left", { voltage: "3.3V" }),
        port("PROBE_SIG", "PROBE_SIG", "output", "analog", "left"),
        port("GND", "GND", "power", "ground", "left"),
        port("DETECT", "DETECT", "input", "gpio", "left", { notes: "Optional probe-present detect." }),
      ],
      {
        riskLevel: "medium",
        description: "Wired capacitive soil-moisture probe connector (power, signal, GND).",
        notes: "Waterproof connector for pilot; add strain relief; power probe only during measurement to reduce corrosion.",
        candidateComponents: ["3-pin or 4-pin waterproof soil probe connector"],
        validationTags: ["soil_connector"],
      },
    ),
    block(
      "soil_protection",
      "Soil Analog Protection / Filter",
      "analog_frontend",
      "soil",
      900,
      540,
      180,
      120,
      [
        port("SIG_IN", "SIG_IN", "input", "analog", "right"),
        port("ADC_OUT", "ADC_OUT", "output", "analog", "left"),
        port("GND", "GND", "power", "ground", "bottom"),
      ],
      {
        riskLevel: "high",
        description: "Series R + RC low-pass + ESD clamp between the probe and the ADC.",
        notes: "Protects the ADC from wet handling, noise and transients. Never wire the probe straight to the ADC.",
        candidateComponents: ["ESD/protection components for external soil line", "Series R + RC filter"],
        validationTags: ["soil_protection"],
      },
    ),
    block(
      "probe_power_switch",
      "Optional Soil Probe Power Switch",
      "analog_frontend",
      "soil",
      1130,
      710,
      180,
      100,
      [
        port("CTRL", "CTRL", "input", "gpio", "left"),
        port("PWR_IN", "3V3", "input", "power", "left", { voltage: "3.3V" }),
        port("PWR_OUT", "PROBE_PWR", "output", "power", "right", { voltage: "3.3V" }),
      ],
      {
        status: "optional",
        priority: "could",
        description: "High-side switch to power the soil probe only during measurement.",
        notes: "Reduces probe corrosion/drift by switching probe power off between reads.",
        candidateComponents: ["Load switch / P-FET + gate resistor"],
      },
    ),
    block(
      "status_led",
      "Status LED",
      "user_output",
      "mcu",
      700,
      700,
      150,
      90,
      [
        port("IN", "LED", "input", "gpio", "left"),
        port("GND", "GND", "power", "ground", "left"),
      ],
      {
        description: "Single status LED via series resistor.",
        notes: "Keep blink patterns simple; app carries detailed troubleshooting.",
        candidateComponents: ["Status LED", "Current-limiting resistor"],
        validationTags: ["status_led"],
      },
    ),
    block(
      "button",
      "Pair / Reset Button",
      "user_input",
      "mcu",
      470,
      620,
      170,
      90,
      [
        port("SIG", "BTN", "output", "gpio", "left"),
        port("GND", "GND", "power", "ground", "left"),
      ],
      {
        description: "Momentary pair/reset button.",
        notes: "Needs a pull-up/pull-down. Long-press = factory reset. Not easy to press accidentally.",
        candidateComponents: ["Tactile switch", "10k pull resistor"],
        validationTags: ["button"],
      },
    ),
    block(
      "debug_header",
      "Programming / Debug Header",
      "debug",
      "debug",
      150,
      340,
      180,
      220,
      [
        port("3V3", "3V3", "power", "power", "right", { voltage: "3.3V" }),
        port("GND", "GND", "power", "ground", "right"),
        port("TX", "TX", "input", "uart", "right"),
        port("RX", "RX", "output", "uart", "right"),
        port("EN", "EN", "bidirectional", "reset", "right"),
        port("BOOT", "IO0", "bidirectional", "boot", "right"),
      ],
      {
        description: "UART programming + serial-log header for pilot bring-up.",
        notes: "Provide reliable flashing + debug access for the pilot batch.",
        candidateComponents: ["6-pin 2.54mm debug header"],
        validationTags: ["debug_header"],
      },
    ),
    block(
      "test_points",
      "Test Point Bank",
      "test",
      "debug",
      150,
      600,
      230,
      170,
      [
        port("TP_5V", "TP_5V", "passive", "power", "left"),
        port("TP_3V3", "TP_3V3", "passive", "power", "left"),
        port("TP_GND", "TP_GND", "passive", "ground", "left"),
        port("TP_SDA", "TP_SDA", "passive", "i2c", "right"),
        port("TP_SCL", "TP_SCL", "passive", "i2c", "right"),
        port("TP_ADC", "TP_ADC", "passive", "analog", "right"),
        port("TP_TX", "TP_TX", "passive", "uart", "left"),
        port("TP_RX", "TP_RX", "passive", "uart", "left"),
      ],
      {
        description: "Exposed pads for the key rails and signals during bring-up.",
        notes: "Standalone probe pads — not wired as nets.",
        candidateComponents: ["Test pads / loops"],
        validationTags: ["test_points"],
      },
    ),
    block(
      "battery_sense",
      "Optional Battery Sense Footprint",
      "optional_future",
      "power",
      980,
      100,
      180,
      90,
      [
        port("VBAT", "VBAT_SENSE", "output", "analog", "left"),
        port("GND", "GND", "power", "ground", "left"),
      ],
      {
        status: "deferred",
        priority: "future",
        description: "Optional resistor-divider battery-voltage sense footprint.",
        notes: "Disabled by default in Rev 0.1. Divider to an ADC1 pin only.",
        candidateComponents: ["Resistor divider (DNP by default)"],
      },
    ),
    block(
      "antenna_note",
      "Antenna Keepout Note",
      "note",
      "mcu",
      700,
      580,
      160,
      70,
      [],
      {
        status: "optional",
        priority: "should",
        riskLevel: "medium",
        description: "Keep the ESP32 antenna clear of copper, metal, cables and wet surfaces.",
        notes: "RF keepout: no copper pour, ground-plane cutout, module vendor keepout respected.",
        layoutHints: ["No copper under antenna", "Antenna at board edge"],
      },
    ),
    block(
      "sensor_zone_note",
      "Sensor Exposure Zone Note",
      "note",
      "sensor",
      1110,
      230,
      170,
      80,
      [],
      {
        status: "optional",
        priority: "should",
        riskLevel: "medium",
        description: "Vented, shaded sensor exposure area with airflow and splash protection.",
        notes: "Temp/RH + light must see greenhouse air/light, not enclosure heat or glare.",
        layoutHints: ["Vented sensor sub-enclosure", "Optical window for light sensor"],
      },
    ),
    block(
      "enclosure_notes",
      "Enclosure / Mechanical Notes",
      "note",
      "mechanical",
      150,
      800,
      240,
      90,
      [],
      {
        status: "optional",
        priority: "should",
        riskLevel: "medium",
        description: "IP54+ target, UV-tolerant, cable strain relief, condensation management.",
        notes: "Co-design PCB + enclosure for airflow vs moisture protection. QR/label handles device identity.",
        layoutHints: ["IP54+ splash/humidity target", "Cable strain relief at soil-probe entry"],
      },
    ),
  ];
}

// ---------- nets ----------

function buildNets(): Net[] {
  return [
    net("net_vbus_5v", "USB_VBUS_5V", "power", ["usb_power", "VBUS_5V"], [["usb_protection", "VBUS_IN"]], { voltage: "5V" }),
    net("net_vbus_prot", "VBUS_PROTECTED", "power", ["usb_protection", "VBUS_OUT"], [["regulator", "VIN"]], { voltage: "5V" }),
    net(
      "net_3v3",
      "3V3_LOGIC",
      "power",
      ["regulator", "VOUT_3V3"],
      [
        ["esp32", "3V3"],
        ["temp_humidity", "VDD"],
        ["light_sensor", "VCC"],
        ["i2c_pullups", "V3V3"],
        ["debug_header", "3V3"],
        ["probe_power_switch", "PWR_IN"],
      ],
      { voltage: "3.3V" },
    ),
    net(
      "net_gnd",
      "GND",
      "ground",
      ["regulator", "GND"],
      [
        ["usb_power", "GND"],
        ["usb_protection", "GND"],
        ["esp32", "GND"],
        ["temp_humidity", "GND"],
        ["light_sensor", "GND"],
        ["soil_connector", "GND"],
        ["soil_protection", "GND"],
        ["debug_header", "GND"],
        ["status_led", "GND"],
        ["button", "GND"],
      ],
    ),
    net(
      "net_sda",
      "I2C_SDA",
      "i2c",
      ["esp32", "SDA"],
      [
        ["temp_humidity", "SDA"],
        ["light_sensor", "SDA"],
        ["i2c_pullups", "SDA"],
      ],
      { protocol: "I2C", notes: "Requires 4.7k pull-up to 3V3." },
    ),
    net(
      "net_scl",
      "I2C_SCL",
      "i2c",
      ["esp32", "SCL"],
      [
        ["temp_humidity", "SCL"],
        ["light_sensor", "SCL"],
        ["i2c_pullups", "SCL"],
      ],
      { protocol: "I2C", notes: "Requires 4.7k pull-up to 3V3." },
    ),
    net("net_soil_pwr", "SOIL_PROBE_PWR", "power", ["probe_power_switch", "PWR_OUT"], [["soil_connector", "PROBE_PWR"]], { voltage: "3.3V" }),
    net("net_soil_raw", "SOIL_SIGNAL_RAW", "analog", ["soil_connector", "PROBE_SIG"], [["soil_protection", "SIG_IN"]]),
    net("net_soil_adc", "SOIL_ADC_FILTERED", "analog", ["soil_protection", "ADC_OUT"], [["esp32", "ADC_SOIL"]], { notes: "ADC1 pin only." }),
    net("net_led", "STATUS_LED_GPIO", "gpio", ["esp32", "GPIO_LED"], [["status_led", "IN"]], { notes: "Via series resistor." }),
    net("net_btn", "PAIR_RESET_GPIO", "gpio", ["esp32", "GPIO_BTN"], [["button", "SIG"]], { notes: "Pull-up/pull-down required." }),
    net("net_tx", "UART_TX", "uart", ["esp32", "TX"], [["debug_header", "TX"]], { protocol: "UART" }),
    net("net_rx", "UART_RX", "uart", ["esp32", "RX"], [["debug_header", "RX"]], { protocol: "UART" }),
    net("net_en", "EN_RESET", "reset", ["esp32", "EN"], [["debug_header", "EN"]]),
    net("net_boot", "BOOT_IO0", "boot", ["esp32", "BOOT"], [["debug_header", "BOOT"]]),
    net("net_vbat", "OPTIONAL_VBAT_SENSE", "analog", ["battery_sense", "VBAT"], [["esp32", "ADC_VBAT"]], { notes: "Only when battery sense is populated." }),
  ];
}

// ---------- power rails ----------

const powerRails: PowerRail[] = [
  {
    id: "rail_usb_5v",
    name: "USB_5V",
    voltage: "5V",
    sourceBlockId: "usb_protection",
    consumers: ["regulator"],
    notes: "Protected 5V from USB-C to the regulator input.",
  },
  {
    id: "rail_3v3",
    name: "3V3_LOGIC",
    voltage: "3.3V",
    sourceBlockId: "regulator",
    consumers: ["esp32", "temp_humidity", "light_sensor", "i2c_pullups", "soil_connector", "debug_header"],
    notes: "Main logic rail. Must survive ESP32 Wi-Fi current peaks.",
  },
];

// ---------- BOM ----------

const bom: Component[] = [
  { id: "bom_u1", blockId: "esp32", reference: "U1", category: "MCU / RF module", candidatePart: "ESP32-class pre-certified module", alternativePart: "ESP32-S3-WROOM-1", required: true, quantity: 1, risk: "medium", notes: "Prefer a certified module to avoid RF re-certification." },
  { id: "bom_j1", blockId: "usb_power", reference: "J1", category: "Connector — USB-C", candidatePart: "USB-C receptacle", required: true, quantity: 1, risk: "low", notes: "Add 5.1k CC resistors." },
  { id: "bom_u2", blockId: "regulator", reference: "U2", category: "Power — regulator", candidatePart: "3.3V regulator sized for ESP32 Wi-Fi peaks", alternativePart: "Buck for efficiency", required: true, quantity: 1, risk: "medium" },
  { id: "bom_u3", blockId: "temp_humidity", reference: "U3", category: "Sensor — temp/RH", candidatePart: "SHT3x/SHT4x-class temp/humidity sensor", alternativePart: "AHT20", required: true, quantity: 1, risk: "high" },
  { id: "bom_u4", blockId: "light_sensor", reference: "U4", category: "Sensor — light", candidatePart: "BH1750/VEML7700-class light sensor", required: false, quantity: 1, risk: "medium" },
  { id: "bom_j2", blockId: "soil_connector", reference: "J2", category: "Connector — soil probe", candidatePart: "3-pin or 4-pin soil probe connector", required: true, quantity: 1, risk: "medium" },
  { id: "bom_rc1", blockId: "soil_protection", reference: "RC1", category: "Protection / filter", candidatePart: "ESD/protection components for external soil probe line", alternativePart: "Series R + RC filter", required: true, quantity: 1, risk: "medium" },
  { id: "bom_r_i2c", blockId: "i2c_pullups", reference: "R2/R3", category: "Passives", candidatePart: "Resistors/capacitors for filtering and pullups", required: true, quantity: 1, risk: "low" },
  { id: "bom_d1", blockId: "status_led", reference: "D1", category: "LED", candidatePart: "Status LED and current-limiting resistor", required: true, quantity: 1, risk: "low" },
  { id: "bom_sw1", blockId: "button", reference: "SW1", category: "Switch", candidatePart: "Tactile switch", required: true, quantity: 1, risk: "low" },
  { id: "bom_j3", blockId: "debug_header", reference: "J3", category: "Connector — debug", candidatePart: "Debug header", required: true, quantity: 1, risk: "low" },
  { id: "bom_tp", blockId: "test_points", reference: "TP*", category: "Test", candidatePart: "Test pads", required: true, quantity: 1, risk: "low" },
  { id: "bom_prot", blockId: "usb_protection", reference: "D2/F1", category: "Protection", candidatePart: "TVS diode + PTC fuse + reverse-polarity FET", required: true, quantity: 1, risk: "low" },
];

// ---------- pin map ----------

const pinMap: PinMapItem[] = [
  { id: "pin_3v3", mcuPin: "3V3", function: "Power rail", connectedToBlockId: "regulator", required: true },
  { id: "pin_gnd", mcuPin: "GND", function: "Ground", required: true },
  { id: "pin_sda", mcuPin: "GPIO21", function: "I2C SDA", connectedToBlockId: "i2c_pullups", required: true, constraints: "Needs 4.7k pull-up." },
  { id: "pin_scl", mcuPin: "GPIO22", function: "I2C SCL", connectedToBlockId: "i2c_pullups", required: true, constraints: "Needs 4.7k pull-up." },
  { id: "pin_adc", mcuPin: "GPIO34", function: "ADC_SOIL", connectedToBlockId: "soil_protection", required: true, constraints: "ADC1, input-only. Do NOT use an ADC2 pin (Wi-Fi conflict)." },
  { id: "pin_led", mcuPin: "GPIO25", function: "GPIO_LED", connectedToBlockId: "status_led", required: true },
  { id: "pin_btn", mcuPin: "GPIO26", function: "GPIO_BTN", connectedToBlockId: "button", required: true, constraints: "Enable a pull resistor." },
  { id: "pin_tx", mcuPin: "GPIO1 (U0TXD)", function: "UART TX", connectedToBlockId: "debug_header", required: true },
  { id: "pin_rx", mcuPin: "GPIO3 (U0RXD)", function: "UART RX", connectedToBlockId: "debug_header", required: true },
  { id: "pin_en", mcuPin: "EN", function: "Reset / enable", connectedToBlockId: "debug_header", required: true },
  { id: "pin_boot", mcuPin: "GPIO0", function: "BOOT / flash select", connectedToBlockId: "debug_header", required: true, constraints: "Strapping pin — keep high for normal boot." },
  { id: "pin_vbat", mcuPin: "GPIO35", function: "Battery sense (optional)", connectedToBlockId: "battery_sense", required: false, constraints: "ADC1 only; populated when battery sense is enabled." },
];

// ---------- test points ----------

const testPoints: TestPoint[] = [
  { id: "tp_5v", label: "TP_5V", signal: "5V rail", locationBlockId: "usb_protection", reason: "Verify input power.", required: true },
  { id: "tp_3v3", label: "TP_3V3", signal: "3.3V rail", locationBlockId: "regulator", reason: "Verify logic rail.", required: true },
  { id: "tp_gnd", label: "TP_GND", signal: "GND", locationBlockId: "regulator", reason: "Scope reference.", required: true },
  { id: "tp_sda", label: "TP_SDA", signal: "I2C SDA", locationBlockId: "esp32", connectedNetId: "net_sda", reason: "Debug I2C bus.", required: true },
  { id: "tp_scl", label: "TP_SCL", signal: "I2C SCL", locationBlockId: "esp32", connectedNetId: "net_scl", reason: "Debug I2C bus.", required: true },
  { id: "tp_adc", label: "TP_ADC_SOIL", signal: "Soil analog (filtered)", locationBlockId: "soil_protection", connectedNetId: "net_soil_adc", reason: "Validate soil signal + filter.", required: true },
  { id: "tp_tx", label: "TP_TX", signal: "UART TX", locationBlockId: "debug_header", reason: "Serial logs.", required: true },
  { id: "tp_rx", label: "TP_RX", signal: "UART RX", locationBlockId: "debug_header", reason: "Serial console.", required: true },
  { id: "tp_en", label: "TP_EN", signal: "EN / reset", locationBlockId: "esp32", reason: "Reset debugging.", required: false },
  { id: "tp_boot", label: "TP_BOOT", signal: "BOOT / IO0", locationBlockId: "esp32", reason: "Manual flash entry.", required: false },
];

// ---------- risks ----------

const risks: Risk[] = [
  { id: "risk_wifi", title: "Weak greenhouse Wi-Fi", severity: "high", affectedBlockIds: ["esp32"], description: "Device may fail its core remote-monitoring promise.", mitigation: "Log RSSI; test in real greenhouses; buffer + retry in firmware.", status: "open" },
  { id: "risk_humidity", title: "Humidity / condensation damages sensor", severity: "high", affectedBlockIds: ["temp_humidity"], description: "Loss of trust and possible failure.", mitigation: "Robust sensor choice, enclosure design, condensation tests.", status: "open" },
  { id: "risk_temp_bias", title: "Temp readings biased by sun / enclosure heat", severity: "high", affectedBlockIds: ["temp_humidity"], description: "False high-temperature alerts.", mitigation: "Placement guidance, airflow, shielding, sensor zoning.", status: "open" },
  { id: "risk_soil_var", title: "Soil readings vary by soil type", severity: "high", affectedBlockIds: ["soil_connector", "soil_protection"], description: "Watering guidance may mislead.", mitigation: "Use categories; conservative wording; pilot calibration.", status: "open" },
  { id: "risk_probe_conn", title: "Probe connector corrodes / fails", severity: "medium", affectedBlockIds: ["soil_connector"], description: "Support and replacement burden.", mitigation: "Waterproof connector, strain relief, switched probe power.", status: "open" },
  { id: "risk_reg", title: "Regulator undersized for Wi-Fi peaks", severity: "medium", affectedBlockIds: ["regulator"], description: "Brownouts/resets during transmit.", mitigation: "Size regulator + bulk caps for burst current.", status: "open" },
  { id: "risk_airflow", title: "Enclosure blocks airflow", severity: "medium", affectedBlockIds: ["temp_humidity"], description: "Biased temp/RH data.", mitigation: "Co-design PCB + enclosure; airflow tests.", status: "open" },
  { id: "risk_adc2", title: "ADC2 misuse with Wi-Fi", severity: "medium", affectedBlockIds: ["esp32"], description: "Soil ADC fails while Wi-Fi is on.", mitigation: "Route soil to an ADC1 pin only.", status: "open" },
];

// ---------- review questions ----------

const reviewQuestions: ReviewQuestion[] = [
  { id: "q1", question: "What is most likely to fail in a humid greenhouse?", category: "Environment", relatedBlockIds: [] },
  { id: "q2", question: "Is the ESP32 module choice appropriate?", category: "Compute", relatedBlockIds: ["esp32"] },
  { id: "q3", question: "Is the antenna placement likely to work in the enclosure?", category: "RF", relatedBlockIds: ["esp32"] },
  { id: "q4", question: "Is USB-C power implemented correctly?", category: "Power", relatedBlockIds: ["usb_power"] },
  { id: "q5", question: "Is the 3.3V regulator sized for ESP32 Wi-Fi peaks?", category: "Power", relatedBlockIds: ["regulator"] },
  { id: "q6", question: "Are temp/humidity sensor placement and protection sensible?", category: "Sensing", relatedBlockIds: ["temp_humidity"] },
  { id: "q7", question: "Is the light sensor worth including in Rev 0.1?", category: "Sensing", relatedBlockIds: ["light_sensor"] },
  { id: "q8", question: "Is the soil probe input protected enough?", category: "Analog", relatedBlockIds: ["soil_protection"] },
  { id: "q9", question: "What connector should be used for pilot soil probes?", category: "Mechanical", relatedBlockIds: ["soil_connector"] },
  { id: "q10", question: "Are there enough test points?", category: "Debug", relatedBlockIds: ["test_points"] },
  { id: "q11", question: "Is the board easy to assemble and debug?", category: "DFM", relatedBlockIds: [] },
  { id: "q12", question: "What should be removed before manufacture?", category: "Scope", relatedBlockIds: [] },
  { id: "q13", question: "What could create CE/RoHS/commercialisation issues later?", category: "Compliance", relatedBlockIds: [] },
  { id: "q14", question: "Is this suitable for a 5–10 board prototype run?", category: "Prototype", relatedBlockIds: [] },
];

// ---------- layout constraints ----------

const layoutConstraints: LayoutConstraint[] = [
  { id: "con_antenna", scope: "rf", text: "ESP32 antenna keepout: no copper/metal/cables under or beside the antenna.", blockId: "esp32" },
  { id: "con_thermal", scope: "thermal", text: "Keep temp/RH sensor away from regulator/MCU heat; ensure airflow.", blockId: "temp_humidity" },
  { id: "con_soil", scope: "net", text: "Soil probe signal must pass through the analog protection/filter before the ADC." },
  { id: "con_optical", scope: "placement", text: "Light sensor needs an optical window; avoid glare/saturation.", blockId: "light_sensor" },
  { id: "con_ip", scope: "board", text: "Target IP54+; UV-tolerant enclosure; cable strain relief." },
  { id: "con_no_mains", scope: "board", text: "No mains voltage anywhere on the board." },
];

/** Build a fresh copy of the default Bloomii MVP project. */
export function createDefaultBloomiiProject(now = "2026-07-04T00:00:00.000Z"): Project {
  const blocks = buildBlocks();
  const nets = buildNets();
  const project: Project = {
    id: "bloomii-mvp",
    schemaVersion: SCHEMA_VERSION,
    projectName: "Bloomii for Greenhouses — Main Device",
    revision: "Rev 0.1 (architecture sketch)",
    productName: "Bloomii for Greenhouses",
    description: "USB-powered smart greenhouse monitor MVP main device.",
    productContext:
      "Bloomii is a USB-powered smart greenhouse companion for private growers. The MVP main device measures greenhouse conditions and turns them into simple app guidance: know when your greenhouse needs attention.",
    operatingEnvironment:
      "Private greenhouse: high humidity, condensation, temperature swings, direct/indirect sunlight, dust, insects, occasional splashes, weak Wi-Fi risk, and wet/dirty user handling.",
    designGoals: [
      "Know when the greenhouse needs attention",
      "Reliable USB-powered telemetry",
      "Credible temp / humidity / soil signals",
      "Basic light context",
      "Clear device online/offline state",
      "Easy pilot debugging and firmware iteration",
      "A simple, reviewable first PCB",
    ],
    lifecycleStage: "MVP prototype (pre-PCB architecture sketch)",
    hardExclusions: [
      "Camera",
      "pH sensor",
      "EC sensor",
      "CO₂ sensor",
      "Automation / actuators",
      "Relays / mains-voltage switching",
      "Valves / fans / grow lights",
      "Solar charging",
      "Gateway architecture",
      "Wireless smart pods",
    ],
    blocks,
    nets,
    components: [],
    powerRails,
    connectors: ["USB-C", "Soil probe", "Debug header"],
    pinMap,
    testPoints,
    bom,
    risks,
    reviewQuestions,
    layoutConstraints,
    decisions: buildDefaultDecisions(),
    notes:
      "First custom PCB should stay USB-first and simple. Device identity handled via QR/label, not electronics. Defer wireless pods, battery-first design and automation until the core value loop is validated.",
    createdAt: now,
    updatedAt: now,
  };
  // Deep-clone so each call is fully independent (module-level arrays are shared).
  return typeof structuredClone === "function" ? structuredClone(project) : (JSON.parse(JSON.stringify(project)) as Project);
}
