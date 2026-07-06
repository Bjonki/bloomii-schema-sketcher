import type { Project } from "@/types/schema";
import { toCsv } from "./exportTypes";

const ADC2_PINS = [0, 2, 4, 12, 13, 14, 15, 25, 26, 27];
const STRAPPING_PINS = [0, 2, 5, 12, 15];

function blockName(project: Project, id?: string): string {
  return id ? project.blocks.find((b) => b.id === id)?.name ?? id : "";
}

/** CSV BOM export. */
export function exportBomCsv(project: Project): string {
  return toCsv(
    ["Reference", "Block", "Category", "Candidate Part", "Alternative Part", "Required", "Quantity", "Risk", "Notes"],
    project.bom.map((b) => [
      b.reference,
      blockName(project, b.blockId),
      b.category,
      b.candidatePart,
      b.alternativePart ?? "",
      b.required ? "yes" : "no",
      b.quantity,
      b.risk,
      b.notes ?? "",
    ]),
  );
}

/** CSV netlist export (one row per net; targets joined). */
export function exportNetlistCsv(project: Project): string {
  return toCsv(
    ["Net Name", "Signal Class", "Voltage", "Protocol", "Source Block", "Source Port", "Target Blocks", "Target Ports", "Risk Flags", "Notes"],
    project.nets.map((n) => [
      n.name,
      n.signalClass,
      n.voltage ?? "",
      n.protocol ?? "",
      blockName(project, n.sourceBlockId),
      n.sourcePortId,
      n.targetBlockIds.map((t) => blockName(project, t)).join("; "),
      n.targetPortIds.join("; "),
      (n.riskFlags ?? []).join("; "),
      n.notes ?? "",
    ]),
  );
}

/** Compute pin-map validation flags for a single pin. */
export function pinMapFlags(_project: Project, pin: Project["pinMap"][number]): string[] {
  const flags: string[] = [];
  const gpio = pin.mcuPin.match(/gpio\s*(\d+)/i);
  const gpioNum = gpio ? Number(gpio[1]) : null;
  const isSoil = /soil/i.test(`${pin.function} ${pin.connectedToBlockId ?? ""}`) || pin.connectedToBlockId === "soil_protection";
  const known = gpioNum !== null || /^(3v3|gnd|en|5v|vbus)$/i.test(pin.mcuPin.trim());

  if (isSoil && gpioNum !== null && ADC2_PINS.includes(gpioNum) && !/adc1/i.test(pin.constraints ?? "")) {
    flags.push("SOIL-ON-ADC2 (unusable with Wi-Fi)");
  }
  if (!known) flags.push("UNKNOWN-PIN (confirm mapping)");
  if (gpioNum !== null && STRAPPING_PINS.includes(gpioNum)) flags.push("STRAPPING-SENSITIVE");
  if (flags.length > 0) flags.push("NEEDS-EXPERT-CONFIRMATION");
  return flags;
}

/** CSV pin-map export with validation flags folded into Notes. */
export function exportPinMapCsv(project: Project): string {
  return toCsv(
    ["MCU Pin", "Function", "Connected To", "Required", "Constraints", "Notes"],
    project.pinMap.map((p) => {
      const flags = pinMapFlags(project, p);
      const notes = [p.notes ?? "", flags.length ? `[FLAGS] ${flags.join("; ")}` : ""].filter(Boolean).join(" ");
      return [p.mcuPin, p.function, blockName(project, p.connectedToBlockId), p.required ? "yes" : "no", p.constraints ?? "", notes];
    }),
  );
}

/** CSV test-point export. */
export function exportTestPointCsv(project: Project): string {
  const netName = (id?: string) => (id ? project.nets.find((n) => n.id === id)?.name ?? id : "");
  return toCsv(
    ["Test Point", "Signal", "Connected Net", "Location Block", "Required", "Reason"],
    project.testPoints.map((t) => [t.label, t.signal, netName(t.connectedNetId), blockName(project, t.locationBlockId), t.required ? "yes" : "no", t.reason]),
  );
}
