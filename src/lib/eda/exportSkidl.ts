import type { Project } from "@/types/schema";
import type { EdaComponentMapping } from "./edaTypes";
import { EDA_DISCLAIMER, isConcreteFootprint, isConcreteSymbol } from "./edaTypes";
import { mappingForBlock } from "./componentMapping";

/** Canonical nets emitted in the SKiDL draft, in a deterministic order. */
const CANONICAL_NETS = [
  "USB_5V",
  "VBUS_PROTECTED",
  "3V3",
  "GND",
  "I2C_SDA",
  "I2C_SCL",
  "SOIL_PROBE_PWR",
  "SOIL_SIGNAL_RAW",
  "SOIL_ADC_FILTERED",
  "STATUS_LED_GPIO",
  "PAIR_RESET_GPIO",
  "UART_TX",
  "UART_RX",
  "EN_RESET",
  "BOOT_IO0",
];

/** Python-safe identifier from an arbitrary id. */
function pyId(id: string): string {
  const s = id.replace(/[^a-zA-Z0-9_]/g, "_");
  return /^[0-9]/.test(s) ? `_${s}` : s;
}

/** Python variable name for a net. */
function netVar(name: string): string {
  return pyId(name);
}

function splitSymbol(symbol: string): { lib: string; part: string } | null {
  const m = symbol.trim().match(/^([A-Za-z0-9_]+):([A-Za-z0-9_.\-+]+)$/);
  return m ? { lib: m[1], part: m[2] } : null;
}

/**
 * SKiDL-style Python DRAFT for engineering discussion.
 *
 * Real-looking SKiDL patterns, but every unverified part stays a TODO comment.
 * No ERC is run and no netlist is generated — this is a scaffold only.
 */
export function exportSkidlDraft(
  project: Project,
  mappings: EdaComponentMapping[],
): string {
  const L: string[] = [];
  const rev = project.revision || "rev";

  // ----- header disclaimer -----
  L.push('"""');
  L.push(`Bloomii MVP — SKiDL draft (rev ${rev})`);
  L.push(`Project: ${project.projectName}`);
  L.push(`Generated: ${new Date().toISOString()}`);
  L.push("");
  L.push(EDA_DISCLAIMER);
  L.push("");
  L.push("This is NOT a complete, runnable SKiDL file. Symbols/footprints are candidate");
  L.push("placeholders, no ERC has been run, and no netlist has been generated. A qualified");
  L.push("engineer must map real library symbols/footprints and verify everything.");
  L.push('"""');
  L.push("");

  // ----- imports -----
  L.push("from skidl import *  # noqa: F401,F403");
  L.push("");
  L.push("set_default_tool(KICAD)");
  L.push("");

  // ----- circuit metadata comments -----
  L.push("# ---------------------------------------------------------------------------");
  L.push("# Circuit metadata");
  L.push("# ---------------------------------------------------------------------------");
  L.push(`# Product: ${project.productName}`);
  L.push(`# Revision: ${rev}`);
  L.push(`# Lifecycle stage: ${project.lifecycleStage}`);
  L.push("# Scope: USB-C powered greenhouse device, ESP32-class module, I2C temp/RH + light,");
  L.push("#        external capacitive soil probe (protected analog input), status LED,");
  L.push("#        pair/reset button, UART debug header, test points.");
  L.push("# Excluded from MVP: camera, pH, EC, CO2, automation, relays, mains, valves, fans,");
  L.push("#        grow lights, solar charging, gateway, wireless smart pods.");
  L.push("");

  // ----- top-level warnings -----
  L.push("# === REQUIRED-REVIEW WARNINGS ===============================================");
  L.push("# WARNING: USB-C requires CC pull-down resistors (5.1k) to enumerate as a sink.");
  L.push("# WARNING: The 3.3V regulator must handle ESP32 Wi-Fi current peaks (~500 mA bursts).");
  L.push("# WARNING: Soil moisture ADC must use an ADC1-compatible pin (ADC2 fails with Wi-Fi).");
  L.push("# WARNING: I2C bus requires 4.7k pull-ups to 3V3 on SDA/SCL.");
  L.push("# WARNING: Soil probe input requires protection/filter before the ADC.");
  L.push("# WARNING: ESP32 antenna keepout must be respected in PCB layout.");
  L.push("# WARNING: Human electronics review is required before PCB manufacture.");
  L.push("# ===========================================================================");
  L.push("");

  // ----- nets -----
  L.push("# ---------------------------------------------------------------------------");
  L.push("# Nets");
  L.push("# ---------------------------------------------------------------------------");
  for (const name of CANONICAL_NETS) {
    L.push(`${netVar(name)} = Net("${name}")`);
  }
  L.push("");

  // ----- parts (mapped -> Part(...), unmapped -> comment) -----
  L.push("# ---------------------------------------------------------------------------");
  L.push("# Parts (mapped -> Part(...); unmapped -> TODO comment)");
  L.push("# ---------------------------------------------------------------------------");
  for (const m of mappings) {
    const varName = pyId(m.blockId);
    const sym = splitSymbol(m.kicadSymbol);
    const concreteSym = isConcreteSymbol(m.kicadSymbol) && sym;
    for (const w of m.warnings) L.push(`# WARNING (${m.role}): ${w}`);
    if (concreteSym) {
      const fp = isConcreteFootprint(m.kicadFootprint) ? `, footprint="${m.kicadFootprint}"` : "";
      const fpComment = isConcreteFootprint(m.kicadFootprint) ? "" : "  # TODO: select footprint";
      L.push(`# ${m.role} — candidate mapping, confidence: ${m.mappingConfidence}`);
      L.push(`${varName} = Part("${sym.lib}", "${sym.part}"${fp})${fpComment}`);
    } else {
      L.push(`# ${m.role} — UNMAPPED (confidence: ${m.mappingConfidence}). Select a symbol before use.`);
      L.push(`# ${varName} = Part("${m.skidlLibrary}", "${m.skidlPartName}")  # TODO symbol + footprint`);
    }
    L.push("");
  }

  // ----- connections (comments; connect only where pin names are trustworthy) -----
  L.push("# ---------------------------------------------------------------------------");
  L.push("# Connections");
  L.push("# Pin names below are logical intent. Confirm exact pin names/numbers against the");
  L.push("# selected module + connector datasheets before uncommenting any connection.");
  L.push("# ---------------------------------------------------------------------------");
  const esp = mappingForBlock(mappings, "esp32");
  const espMapped = esp && isConcreteSymbol(esp.kicadSymbol);
  L.push("# --- Power tree ---");
  L.push("# TODO connect USB_5V        += usb_power['VBUS'], usb_protection['VBUS_IN']");
  L.push("# TODO connect VBUS_PROTECTED += usb_protection['VBUS_OUT'], regulator['VIN']");
  L.push("# TODO connect 3V3           += regulator['VOUT'], esp32['3V3'], temp_humidity['VDD'], light_sensor['VCC'], debug_header['3V3']");
  L.push("# TODO connect GND           += all block GND pins");
  L.push("");
  L.push("# --- I2C bus (needs 4.7k pull-ups to 3V3) ---");
  L.push("# TODO connect I2C_SDA += esp32['SDA'], temp_humidity['SDA'], light_sensor['SDA']");
  L.push("# TODO connect I2C_SCL += esp32['SCL'], temp_humidity['SCL'], light_sensor['SCL']");
  L.push("");
  L.push("# --- Soil analog chain ---");
  L.push("# TODO connect SOIL_PROBE_PWR    += probe_power_switch['PWR_OUT'], soil_connector['PROBE_PWR']");
  L.push("# TODO connect SOIL_SIGNAL_RAW   += soil_connector['PROBE_SIG'], soil_protection['SIG_IN']");
  L.push("# TODO connect soil analog filtered net to an ADC1-capable ESP32 pin, NOT ADC2:");
  L.push("# TODO connect SOIL_ADC_FILTERED += soil_protection['ADC_OUT'], esp32['ADC1_PIN']");
  L.push("");
  L.push("# --- User IO + debug ---");
  L.push("# TODO connect STATUS_LED_GPIO += esp32['GPIO_LED'], status_led['A']  # via series resistor");
  L.push("# TODO connect PAIR_RESET_GPIO += esp32['GPIO_BTN'], button['SIG']     # with pull resistor");
  L.push("# TODO connect UART_TX += esp32['TX'], debug_header['TX']");
  L.push("# TODO connect UART_RX += esp32['RX'], debug_header['RX']");
  L.push("# TODO connect EN_RESET += esp32['EN'], debug_header['EN']");
  L.push("# TODO connect BOOT_IO0 += esp32['IO0'], debug_header['IO0']");
  if (espMapped) {
    L.push("");
    L.push("# NOTE: ESP32 symbol is mapped, but exact pin names still require datasheet");
    L.push("#       confirmation before these connections are made live.");
  }
  L.push("");

  // ----- ERC + netlist placeholders -----
  L.push("# ---------------------------------------------------------------------------");
  L.push("# ERC + netlist generation (intentionally NOT executed in this draft)");
  L.push("# ---------------------------------------------------------------------------");
  L.push("# TODO: once parts + connections are real, run electrical rule check:");
  L.push("# ERC()");
  L.push("# TODO: then generate a netlist for PCB layout:");
  L.push("# generate_netlist()");
  L.push("");
  L.push("# END OF DRAFT — not validated, not manufacturing-ready.");
  L.push("");
  return L.join("\n");
}
