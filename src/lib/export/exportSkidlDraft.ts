import type { Project } from "@/types/schema";
import { EXPORT_DISCLAIMER } from "./exportTypes";

function pyId(id: string): string {
  const s = id.replace(/[^a-zA-Z0-9_]/g, "_");
  return /^[0-9]/.test(s) ? `_${s}` : s;
}

const CANONICAL_NETS = [
  "USB_5V",
  "VBUS_PROTECTED",
  "V3V3",
  "GND",
  "I2C_SDA",
  "I2C_SCL",
  "SOIL_SIGNAL_RAW",
  "SOIL_ADC_FILTERED",
  "STATUS_LED_GPIO",
  "PAIR_RESET_GPIO",
  "UART_TX",
  "UART_RX",
  "EN_RESET",
  "BOOT_IO0",
];

const PLACEHOLDER_PARTS: { var: string; comment: string; part: string }[] = [
  { var: "usb_c", comment: "USB-C connector", part: "USB-C receptacle (power-only)" },
  { var: "protection", comment: "Input protection block", part: "TVS + PTC fuse + reverse-polarity FET" },
  { var: "regulator", comment: "3.3V regulator", part: "3.3V regulator sized for ESP32 Wi-Fi peaks" },
  { var: "esp32", comment: "ESP32 module", part: "ESP32-class pre-certified module" },
  { var: "temp_rh", comment: "Temp/RH sensor", part: "SHT3x/SHT4x-class sensor" },
  { var: "light", comment: "Light sensor", part: "BH1750/VEML7700-class sensor" },
  { var: "soil_conn", comment: "Soil probe connector", part: "3/4-pin waterproof connector" },
  { var: "soil_filter", comment: "Analog protection / filter", part: "Series R + RC low-pass + ESD clamp" },
  { var: "led", comment: "Status LED", part: "LED + current-limiting resistor" },
  { var: "button", comment: "Pair/reset button", part: "Tactile switch + pull resistor" },
  { var: "debug", comment: "Programming / debug header", part: "6-pin UART header" },
  { var: "test_points", comment: "Test points", part: "Test pads / loops" },
];

/**
 * A commented SKiDL-STYLE draft for engineering discussion. It is NOT a complete,
 * runnable SKiDL file: symbols/footprints are placeholders (TODOs).
 */
export function exportSkidlDraft(project: Project): string {
  const L: string[] = [];
  L.push('"""');
  L.push(`Bloomii MVP — SKiDL-style draft for engineering discussion.`);
  L.push(`Project: ${project.projectName} (${project.revision})`);
  L.push("");
  L.push(EXPORT_DISCLAIMER);
  L.push("");
  L.push("This is NOT a complete working SKiDL file. Symbols and footprints are");
  L.push("placeholders and no ERC has been run. A qualified engineer must map real");
  L.push("library symbols/footprints and verify everything before use.");
  L.push('"""');
  L.push("");
  L.push("# TODO: Replace Part(...) placeholders with actual library symbols and footprints.");
  L.push("# TODO: Verify ESP32 module pinout against selected module datasheet.");
  L.push("# WARNING: USB-C requires CC pull-down resistors (5.1k) to enumerate as a sink.");
  L.push("# WARNING: Size the 3.3V regulator for ESP32 Wi-Fi peak current (~500 mA bursts).");
  L.push("# WARNING: Respect ESP32 antenna keepout (no copper/metal/cables nearby).");
  L.push("# WARNING: Soil moisture must use an ADC1-capable pin if Wi-Fi is active.");
  L.push("# WARNING: Soil probe signal must pass through protection/filter before the ADC.");
  L.push("# WARNING: Add 4.7k I2C pull-ups to 3V3 on SDA/SCL.");
  L.push("# WARNING: Provide test points for 5V, 3V3, GND, soil ADC, SDA, SCL, TX, RX.");
  L.push("");
  L.push("from skidl import Part, Net  # noqa: F401");
  L.push("");
  L.push("# ---------------------------------------------------------------------------");
  L.push("# Nets");
  L.push("# ---------------------------------------------------------------------------");
  for (const net of CANONICAL_NETS) {
    L.push(`${pyId("net_" + net)} = Net("${net}")`);
  }
  L.push("");
  L.push("# ---------------------------------------------------------------------------");
  L.push("# Placeholder parts (TODO: real symbols + footprints)");
  L.push("# ---------------------------------------------------------------------------");
  for (const p of PLACEHOLDER_PARTS) {
    L.push(`# ${p.comment}`);
    L.push(`${pyId(p.var)} = Part("Device", "U", value="${p.part}", footprint="TODO:FOOTPRINT")  # TODO symbol`);
  }
  L.push("");
  L.push("# ---------------------------------------------------------------------------");
  L.push("# Connections (pseudo-SKiDL — logical labels, not real pin numbers)");
  L.push("# ---------------------------------------------------------------------------");
  L.push("# net_USB_5V        += usb_c['VBUS'], protection['VBUS_IN']");
  L.push("# net_VBUS_PROTECTED += protection['VBUS_OUT'], regulator['VIN']");
  L.push("# net_V3V3          += regulator['VOUT'], esp32['3V3'], temp_rh['VDD'], light['VCC'], debug['3V3']");
  L.push("# net_GND           += (all block GND pins)");
  L.push("# net_I2C_SDA       += esp32['SDA'], temp_rh['SDA'], light['SDA']  # 4.7k pull-up to 3V3");
  L.push("# net_I2C_SCL       += esp32['SCL'], temp_rh['SCL'], light['SCL']  # 4.7k pull-up to 3V3");
  L.push("# net_SOIL_SIGNAL_RAW   += soil_conn['SIG'], soil_filter['SIG_IN']");
  L.push("# net_SOIL_ADC_FILTERED += soil_filter['ADC_OUT'], esp32['ADC_SOIL']  # ADC1 pin only");
  L.push("# net_STATUS_LED_GPIO   += esp32['GPIO_LED'], led['A']  # via series resistor");
  L.push("# net_PAIR_RESET_GPIO   += esp32['GPIO_BTN'], button['SIG']  # pull-up/pull-down");
  L.push("# net_UART_TX   += esp32['TX'], debug['TX']");
  L.push("# net_UART_RX   += esp32['RX'], debug['RX']");
  L.push("# net_EN_RESET  += esp32['EN'], debug['EN']");
  L.push("# net_BOOT_IO0  += esp32['IO0'], debug['IO0']");
  L.push("");
  L.push("# NOTE: generate_netlist() is intentionally NOT called — this is a draft only.");
  L.push("");
  return L.join("\n");
}
