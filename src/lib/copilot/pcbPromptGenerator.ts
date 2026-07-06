import type { Project } from "@/types/schema";
import type { CopilotResponse } from "./copilotTypes";
import { activeBlocks, makeAction, makeCard } from "./templates";
import { buildPcbConstraints, exportPcbConstraintsBrief } from "@/lib/pcb";

/** Build a structured prompt for a PCB / schematic designer. */
export function buildPcbDesignerPrompt(project: Project): string {
  const active = activeBlocks(project);
  const name = (id?: string) => (id ? project.blocks.find((b) => b.id === id)?.name ?? id : "");
  const sensors = active.filter((b) => b.category === "sensor").map((b) => b.name);
  const constraints = project.layoutConstraints.map((c) => `- [${c.scope}] ${c.text}`);
  const pcbBrief = exportPcbConstraintsBrief(project, buildPcbConstraints(project));

  return [
    `PCB / schematic design brief — ${project.projectName} (${project.revision})`,
    "This is an architecture sketch to be turned into a reviewed schematic + PCB. It is NOT manufacturing-ready. Please apply your own engineering judgement and flag anything unsafe or unmanufacturable.",
    "",
    "REQUIRED SCHEMATIC BLOCKS",
    ...active.map((b) => `- ${b.name} (${b.category})`),
    "",
    "POWER REQUIREMENTS",
    "- USB-C input (power-only), 5V VBUS, with CC pull-down resistors.",
    "- Input protection: TVS + reverse-polarity + resettable fuse.",
    "- 3.3V regulator sized for ESP32 Wi-Fi current peaks (~500 mA bursts) with bulk + decoupling caps.",
    ...project.powerRails.map((r) => `- Rail ${r.name} (${r.voltage}) from ${name(r.sourceBlockId)} → ${r.consumers.map(name).join(", ")}`),
    "",
    "ESP32 REQUIREMENTS",
    "- Pre-certified ESP32-class module (avoid designing RF from a bare chip).",
    "- Antenna keepout respected (no copper/metal/cables/wet surfaces nearby).",
    "- EN + IO0 boot straps with correct RC/pull configuration.",
    "- Soil ADC on an ADC1-capable pin (never ADC2 while Wi-Fi is active).",
    "",
    "SENSOR REQUIREMENTS",
    sensors.length ? sensors.map((s) => `- ${s} on the shared I2C bus with 4.7k pull-ups to 3V3.`).join("\n") : "- I2C sensors on a shared bus with pull-ups.",
    "- Temp/RH sensor placed for airflow, away from regulator/MCU heat, protected from condensation.",
    "",
    "SOIL PROBE INTERFACE",
    "- External wired capacitive probe: power, signal, GND (waterproof connector, strain relief).",
    "- Analog protection/filter (series R + RC low-pass + ESD clamp) BEFORE the ADC — never direct.",
    "- Optional high-side switch to power the probe only during measurement.",
    "",
    "TEST / DEBUG REQUIREMENTS",
    "- UART programming/debug header (TX/RX/EN/IO0 + 3V3/GND).",
    "- Test points: " + project.testPoints.map((t) => t.label).join(", ") + ".",
    "",
    "LAYOUT CONSTRAINTS",
    constraints.length ? constraints.join("\n") : "- Antenna keepout, sensor exposure, and thermal separation.",
    "",
    "GENERATED PCB LAYOUT CONSTRAINTS",
    pcbBrief,
    "",
    "ENVIRONMENTAL CONSTRAINTS",
    `- ${project.operatingEnvironment}`,
    "- Target IP54+; UV-tolerant enclosure; condensation management; cable strain relief.",
    "",
    "EXCLUSIONS (do NOT add)",
    project.hardExclusions.map((x) => `- ${x}`).join("\n"),
    "",
    "DELIVERABLES REQUESTED",
    "- Reviewed schematic (with your corrections + rationale).",
    "- Part/footprint choices for the candidate blocks (call out risky/expensive/hard-to-source parts).",
    "- PCB placement honouring the constraints above.",
    "- ERC pass + notes on anything you changed or flagged.",
    "- A short list of what to remove/simplify before a 5–10 board pilot.",
  ].join("\n");
}

/** Wrap the PCB prompt as a Copilot response with a copy card. */
export function generatePcbPrompt(project: Project): CopilotResponse {
  const text = buildPcbDesignerPrompt(project);
  return {
    intent: "pcb_prompt",
    content: ["## PCB designer prompt", "", "Structured brief for a PCB/schematic designer:", "", "```text", text, "```"].join("\n"),
    relatedBlockIds: [],
    relatedNetIds: [],
    actions: [
      makeCard({
        title: "Copy PCB designer prompt",
        description: "Structured brief for a PCB/schematic designer.",
        severity: "info",
        actionType: "copy_text",
        relatedBlockIds: [],
        copyText: text,
        action: makeAction({ actionType: "copy_text", copyText: text }),
      }),
    ],
  };
}
