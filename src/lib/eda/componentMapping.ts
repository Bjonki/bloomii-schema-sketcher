import type { Project } from "@/types/schema";
import type { EdaComponentMapping, EdaMappingConfidence } from "./edaTypes";

/**
 * Default Bloomii MVP component mappings.
 *
 * These are CANDIDATE PLACEHOLDERS, not final part selections. We deliberately
 * do not invent exact orderable parts — mapping confidence stays low/unmapped
 * until a human confirms symbols, footprints and datasheets.
 */

interface MappingSpec {
  blockId: string;
  role: string;
  genericName: string;
  kicadSymbol: string;
  kicadFootprint: string;
  skidlLibrary: string;
  skidlPartName: string;
  mappingConfidence: EdaMappingConfidence;
  exactPartRequired: boolean;
  warnings: string[];
  notes?: string;
}

/** Canonical Bloomii MVP mapping specs, keyed by design block id. */
export const DEFAULT_MAPPING_SPECS: MappingSpec[] = [
  {
    blockId: "usb_power",
    role: "USB-C Power Input",
    genericName: "USB-C Receptacle, USB2.0 power-only",
    kicadSymbol: "Connector:USB_C_Receptacle_USB2.0",
    kicadFootprint: "TODO_SELECT_USB_C_FOOTPRINT",
    skidlLibrary: "Connector",
    skidlPartName: "USB_C_Receptacle_USB2.0",
    mappingConfidence: "low",
    exactPartRequired: true,
    warnings: [
      "Verify exact connector footprint against chosen supplier part.",
      "USB-C requires 5.1k CC pull-down resistors to enumerate as a power sink.",
    ],
  },
  {
    blockId: "usb_protection",
    role: "USB Input Protection",
    genericName: "TVS + PTC fuse + reverse-polarity FET",
    kicadSymbol: "TODO_PROTECTION_SYMBOL",
    kicadFootprint: "TODO",
    skidlLibrary: "Device",
    skidlPartName: "TODO_INPUT_PROTECTION",
    mappingConfidence: "unmapped",
    exactPartRequired: true,
    warnings: ["Select protection parts after surge / ESD / reverse-polarity review."],
  },
  {
    blockId: "regulator",
    role: "3.3V Regulator",
    genericName: "3.3V regulator sized for ESP32 Wi-Fi peaks",
    kicadSymbol: "Regulator_Linear:TODO or Regulator_Switching:TODO",
    kicadFootprint: "TODO",
    skidlLibrary: "Regulator_Linear",
    skidlPartName: "TODO_3V3_REGULATOR",
    mappingConfidence: "unmapped",
    exactPartRequired: true,
    warnings: ["Select regulator after current budget and thermal review (ESP32 Wi-Fi bursts ~500 mA)."],
  },
  {
    blockId: "esp32",
    role: "ESP32 Module",
    genericName: "ESP32-class certified module",
    kicadSymbol: "RF_Module:ESP32-WROOM-32",
    kicadFootprint: "RF_Module:ESP32-WROOM-32",
    skidlLibrary: "RF_Module",
    skidlPartName: "ESP32-WROOM-32",
    mappingConfidence: "medium",
    exactPartRequired: true,
    warnings: ["Verify selected ESP32 module pinout, antenna keepout, and strapping pins."],
    notes: "WROOM placeholder — confirm against the module actually selected.",
  },
  {
    blockId: "i2c_pullups",
    role: "I2C Pull-ups",
    genericName: "2x 4.7k pull-up resistors to 3V3",
    kicadSymbol: "Device:R",
    kicadFootprint: "TODO_RESISTOR",
    skidlLibrary: "Device",
    skidlPartName: "R",
    mappingConfidence: "medium",
    exactPartRequired: false,
    warnings: ["Confirm 4.7k value and resistor package."],
  },
  {
    blockId: "temp_humidity",
    role: "Temp/Humidity Sensor",
    genericName: "SHT3x/SHT4x-class I2C sensor",
    kicadSymbol: "Sensor_Humidity:TODO",
    kicadFootprint: "TODO",
    skidlLibrary: "Sensor_Humidity",
    skidlPartName: "TODO_SHT",
    mappingConfidence: "low",
    exactPartRequired: true,
    warnings: ["Select exact SHT variant and package."],
  },
  {
    blockId: "light_sensor",
    role: "Light Sensor",
    genericName: "BH1750/VEML7700-class I2C lux sensor",
    kicadSymbol: "Sensor_Optical:TODO",
    kicadFootprint: "TODO",
    skidlLibrary: "Sensor_Optical",
    skidlPartName: "TODO_LUX",
    mappingConfidence: "low",
    exactPartRequired: true,
    warnings: ["Exact part affects I2C address, dynamic range, and optical placement."],
  },
  {
    blockId: "soil_connector",
    role: "Soil Probe Connector",
    genericName: "3-pin or 4-pin connector",
    kicadSymbol: "Connector_Generic:Conn_01x03 or Conn_01x04",
    kicadFootprint: "TODO_CONNECTOR",
    skidlLibrary: "Connector_Generic",
    skidlPartName: "Conn_01x03",
    mappingConfidence: "low",
    exactPartRequired: true,
    warnings: ["Connector must be chosen for pilot durability and wet handling."],
  },
  {
    blockId: "soil_protection",
    role: "Soil Analog Protection / Filter",
    genericName: "Series R + RC low-pass + ESD clamp",
    kicadSymbol: "TODO_ANALOG_FILTER",
    kicadFootprint: "TODO",
    skidlLibrary: "Device",
    skidlPartName: "TODO_SOIL_FILTER",
    mappingConfidence: "unmapped",
    exactPartRequired: true,
    warnings: ["Never wire the probe straight to the ADC — protection/filter required first."],
  },
  {
    blockId: "probe_power_switch",
    role: "Soil Probe Power Switch (optional)",
    genericName: "High-side load switch / P-FET",
    kicadSymbol: "TODO_LOAD_SWITCH",
    kicadFootprint: "TODO",
    skidlLibrary: "Device",
    skidlPartName: "TODO_LOAD_SWITCH",
    mappingConfidence: "unmapped",
    exactPartRequired: false,
    warnings: ["Optional — only needed to switch probe power between measurements."],
  },
  {
    blockId: "status_led",
    role: "Status LED",
    genericName: "LED + resistor",
    kicadSymbol: "Device:LED",
    kicadFootprint: "TODO_LED",
    skidlLibrary: "Device",
    skidlPartName: "LED",
    mappingConfidence: "medium",
    exactPartRequired: false,
    warnings: [],
  },
  {
    blockId: "button",
    role: "Pair/Reset Button",
    genericName: "tactile switch",
    kicadSymbol: "Switch:SW_Push",
    kicadFootprint: "TODO_SWITCH",
    skidlLibrary: "Switch",
    skidlPartName: "SW_Push",
    mappingConfidence: "medium",
    exactPartRequired: false,
    warnings: [],
  },
  {
    blockId: "debug_header",
    role: "Debug Header",
    genericName: "1x6 or 1x8 programming/debug header",
    kicadSymbol: "Connector_Generic:Conn_01x06 or Conn_01x08",
    kicadFootprint: "TODO_HEADER",
    skidlLibrary: "Connector_Generic",
    skidlPartName: "Conn_01x06",
    mappingConfidence: "medium",
    exactPartRequired: false,
    warnings: [],
  },
  {
    blockId: "test_points",
    role: "Test Points",
    genericName: "PCB test pad",
    kicadSymbol: "TestPoint:TestPoint",
    kicadFootprint: "TestPoint:TestPoint_Pad_D1.0mm or TODO",
    skidlLibrary: "Connector",
    skidlPartName: "TestPoint",
    mappingConfidence: "medium",
    exactPartRequired: false,
    warnings: [],
  },
  {
    blockId: "battery_sense",
    role: "Battery Sense Footprint (optional, DNP)",
    genericName: "resistor divider to ADC1",
    kicadSymbol: "Device:R",
    kicadFootprint: "TODO_RESISTOR",
    skidlLibrary: "Device",
    skidlPartName: "R",
    mappingConfidence: "unmapped",
    exactPartRequired: false,
    warnings: ["Disabled by default (DNP) in Rev 0.1."],
  },
];

const SPEC_BY_BLOCK = new Map(DEFAULT_MAPPING_SPECS.map((s) => [s.blockId, s]));

function refForBlock(project: Project, blockId: string): string | undefined {
  return project.bom.find((b) => b.blockId === blockId)?.reference;
}

function candidatePartFor(project: Project, blockId: string, fallback: string): string {
  return project.bom.find((b) => b.blockId === blockId)?.candidatePart || fallback;
}

/**
 * Build the default candidate mappings for a project. One mapping per design
 * block (excluding pure note blocks). Deterministic ids (`map_<blockId>`).
 */
export function buildDefaultEdaMappings(project: Project): EdaComponentMapping[] {
  const mappings: EdaComponentMapping[] = [];
  for (const block of project.blocks) {
    if (block.category === "note") continue;
    const spec = SPEC_BY_BLOCK.get(block.id);
    if (spec) {
      mappings.push({
        id: `map_${block.id}`,
        blockId: block.id,
        componentId: refForBlock(project, block.id),
        role: spec.role,
        genericName: spec.genericName,
        candidatePart: candidatePartFor(project, block.id, spec.genericName),
        kicadSymbol: spec.kicadSymbol,
        kicadFootprint: spec.kicadFootprint,
        skidlLibrary: spec.skidlLibrary,
        skidlPartName: spec.skidlPartName,
        mappingConfidence: spec.mappingConfidence,
        exactPartRequired: spec.exactPartRequired,
        notes: spec.notes,
        warnings: [...spec.warnings],
      });
    } else {
      // Robust fallback for any block without an explicit spec.
      mappings.push({
        id: `map_${block.id}`,
        blockId: block.id,
        componentId: refForBlock(project, block.id),
        role: block.name,
        genericName: block.name,
        candidatePart: candidatePartFor(project, block.id, block.name),
        kicadSymbol: "TODO_SYMBOL",
        kicadFootprint: "TODO_FOOTPRINT",
        skidlLibrary: "Device",
        skidlPartName: "TODO",
        mappingConfidence: "unmapped",
        exactPartRequired: false,
        warnings: ["No default mapping — a human must select a symbol and footprint."],
      });
    }
  }
  return mappings;
}

/**
 * Reconcile stored mappings against the current project: keep human edits by id,
 * add any newly-present blocks, drop mappings for removed blocks.
 */
export function reconcileEdaMappings(
  project: Project,
  existing: EdaComponentMapping[],
): EdaComponentMapping[] {
  const defaults = buildDefaultEdaMappings(project);
  const byId = new Map(existing.map((m) => [m.id, m]));
  return defaults.map((def) => byId.get(def.id) ?? def);
}

/** Look up a mapping by block id. */
export function mappingForBlock(
  mappings: EdaComponentMapping[],
  blockId: string,
): EdaComponentMapping | undefined {
  return mappings.find((m) => m.blockId === blockId);
}
