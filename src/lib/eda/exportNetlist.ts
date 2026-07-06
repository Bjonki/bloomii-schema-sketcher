import type { Project } from "@/types/schema";
import { toCsv } from "@/lib/export";
import type { EdaComponentMapping, EdaNet } from "./edaTypes";
import { EDA_DISCLAIMER } from "./edaTypes";
import { mappingForBlock } from "./componentMapping";

const ADC2_PINS = [0, 2, 4, 12, 13, 14, 15, 25, 26, 27];

function blockName(project: Project, id?: string): string {
  return id ? project.blocks.find((b) => b.id === id)?.name ?? id : "";
}

/** Reference designator for a block, falling back to its name. */
function reference(
  project: Project,
  mappings: EdaComponentMapping[],
  blockId: string,
): string {
  const map = mappingForBlock(mappings, blockId);
  if (map?.componentId) return map.componentId;
  return project.bom.find((b) => b.blockId === blockId)?.reference ?? blockName(project, blockId);
}

function netWarnings(net: Project["nets"][number]): string[] {
  const warnings: string[] = [];
  if (net.signalClass === "i2c") warnings.push("Requires 4.7k pull-up to 3V3.");
  if (net.signalClass === "analog" && /soil/i.test(`${net.name} ${net.notes ?? ""}`)) {
    warnings.push("Route to an ADC1-capable ESP32 pin (ADC2 is unusable with Wi-Fi).");
    warnings.push("Signal must pass through protection/filter before the ADC.");
  }
  if (net.signalClass === "power" && /5v|vbus/i.test(net.name)) {
    warnings.push("USB-C CC pull-down resistors required; size regulator for Wi-Fi peaks.");
  }
  return warnings;
}

/** Build EDA-oriented nets from the project (source + targets, refs + pins). */
export function buildEdaNets(
  project: Project,
  mappings: EdaComponentMapping[],
): EdaNet[] {
  return project.nets.map((net) => {
    const refs: string[] = [];
    const pins: string[] = [];
    const push = (blockId: string, portId: string) => {
      const ref = reference(project, mappings, blockId);
      if (!refs.includes(ref)) refs.push(ref);
      pins.push(`${ref}.${portId}`);
    };
    push(net.sourceBlockId, net.sourcePortId);
    net.targetBlockIds.forEach((bid, i) => push(bid, net.targetPortIds[i] ?? "?"));
    return {
      name: net.name,
      signalClass: net.signalClass,
      voltage: net.voltage,
      connectedReferences: refs,
      connectedPins: pins,
      notes: net.notes,
      warnings: netWarnings(net),
    };
  });
}

/** Netlist CSV for KiCad/PCB handoff (one row per net). */
export function exportEdaNetlistCsv(
  project: Project,
  mappings: EdaComponentMapping[],
): string {
  const nets = buildEdaNets(project, mappings);
  const header = `# ${EDA_DISCLAIMER}`;
  const csv = toCsv(
    ["Net Name", "Signal Class", "Voltage", "Connected References", "Connected Pins", "Warnings", "Notes"],
    nets.map((n) => [
      n.name,
      n.signalClass,
      n.voltage ?? "",
      n.connectedReferences.join("; "),
      n.connectedPins.join("; "),
      n.warnings.join(" | "),
      n.notes ?? "",
    ]),
  );
  return `${header}\r\n${csv}`;
}

/** Pin-map ADC-safety helper reused by the report (soil on ADC2 = red flag). */
function pinFlags(pin: Project["pinMap"][number]): string[] {
  const flags: string[] = [];
  const gpio = pin.mcuPin.match(/gpio\s*(\d+)/i);
  const gpioNum = gpio ? Number(gpio[1]) : null;
  const isSoil = /soil|adc_soil/i.test(`${pin.function} ${pin.connectedToBlockId ?? ""}`);
  if (isSoil && gpioNum !== null && ADC2_PINS.includes(gpioNum) && !/adc1/i.test(pin.constraints ?? "")) {
    flags.push("SOIL-ON-ADC2");
  }
  return flags;
}

/** Human-readable component mapping report (Markdown table). */
export function exportComponentMappingReport(
  project: Project,
  mappings: EdaComponentMapping[],
): string {
  const L: string[] = [];
  L.push(`# Bloomii Component Mapping Report — ${project.projectName} (${project.revision})`);
  L.push("");
  L.push(`> ${EDA_DISCLAIMER}`);
  L.push("");
  L.push(`Generated: ${new Date().toISOString()}`);
  L.push("");
  L.push("## Component → KiCad / SKiDL mapping");
  L.push("");
  L.push("| Block | Component role | Candidate part | KiCad symbol | KiCad footprint | SKiDL library/part | Confidence | Warnings |");
  L.push("|---|---|---|---|---|---|---|---|");
  for (const m of mappings) {
    const block = blockName(project, m.blockId);
    const skidl = `${m.skidlLibrary}:${m.skidlPartName}`;
    const warn = m.warnings.length ? m.warnings.join(" ") : "—";
    L.push(
      `| ${block} | ${m.role} | ${m.candidatePart} | \`${m.kicadSymbol}\` | \`${m.kicadFootprint}\` | \`${skidl}\` | ${m.mappingConfidence}${m.exactPartRequired ? " (exact part required)" : ""} | ${warn} |`,
    );
  }
  L.push("");

  const unmapped = mappings.filter((m) => m.mappingConfidence === "unmapped");
  const todoFootprints = mappings.filter((m) => /todo/i.test(m.kicadFootprint));
  L.push("## Open mapping items");
  L.push("");
  if (unmapped.length === 0) L.push("- All components have at least a candidate mapping.");
  for (const m of unmapped) L.push(`- **Unmapped:** ${m.role} (${blockName(project, m.blockId)}) — select a symbol + part.`);
  for (const m of todoFootprints) L.push(`- **Footprint TODO:** ${m.role} — \`${m.kicadFootprint}\``);
  L.push("");

  const soilFlags = project.pinMap.flatMap((p) => pinFlags(p).map((f) => `${p.mcuPin} (${p.function}): ${f}`));
  if (soilFlags.length) {
    L.push("## Pin-map electrical flags");
    L.push("");
    for (const f of soilFlags) L.push(`- ${f} — move soil analog input to an ADC1-capable pin.`);
    L.push("");
  }

  L.push("---");
  L.push("");
  L.push("_This report lists candidate placeholders only. Confidence levels below `verified` mean a human has not confirmed the part. Nothing here is electrically validated._");
  L.push("");
  return L.join("\n");
}
