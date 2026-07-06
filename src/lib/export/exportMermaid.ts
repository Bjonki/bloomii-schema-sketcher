import type { Project } from "@/types/schema";
import { EXPORT_DISCLAIMER } from "./exportTypes";

function safe(id: string): string {
  return id.replace(/[^a-zA-Z0-9_]/g, "_");
}
function label(text: string): string {
  return text.replace(/"/g, "'").replace(/[[\]{}|<>]/g, " ");
}

/**
 * Mermaid flowchart. Uses a clean canonical Bloomii layout when the default
 * blocks are present, otherwise derives the graph from the project's nets.
 */
export function exportMermaid(project: Project): string {
  const ids = new Set(project.blocks.filter((b) => b.status !== "excluded").map((b) => b.id));
  const canonical = ["usb_power", "usb_protection", "regulator", "esp32", "temp_humidity", "soil_connector", "soil_protection"].every((id) => ids.has(id));

  const header = [
    `%% ${EXPORT_DISCLAIMER}`,
    "%% Exclusions: no camera, pH/EC/CO₂, automation, relays, valves, fans, grow-lights, mains, solar, wireless pods, gateway.",
    "%% Key risks: greenhouse Wi-Fi, humidity/condensation, temp bias by heat, soil variance, ESP32 power peaks.",
    "flowchart LR",
  ];

  if (canonical) {
    return [
      ...header,
      "  USB[USB-C Power Input] --> PROT[Input Protection]",
      "  PROT --> REG[3.3V Regulator]",
      "  REG --> ESP[ESP32 Module]",
      "  ESP --> I2C[I2C Bus]",
      "  I2C --> TH[Temp/Humidity Sensor]",
      ids.has("light_sensor") ? "  I2C --> LIGHT[Light Sensor]" : "",
      "  SOIL[Soil Probe Connector] --> FILTER[Analog Protection / Filter]",
      "  FILTER --> ESP",
      "  ESP --> LED[Status LED]",
      "  BTN[Pair/Reset Button] --> ESP",
      "  ESP --> DBG[Programming / Debug Header]",
      "  ESP --> WIFI[Wi-Fi Telemetry]",
    ]
      .filter(Boolean)
      .join("\n");
  }

  // Dynamic fallback from nets.
  const active = project.blocks.filter((b) => b.status !== "excluded" && b.category !== "note");
  const nodeIds = new Set(active.map((b) => b.id));
  const lines = [...header];
  for (const b of active) lines.push(`  ${safe(b.id)}["${label(b.name)}"]`);
  for (const n of project.nets) {
    if (!nodeIds.has(n.sourceBlockId)) continue;
    n.targetBlockIds.forEach((t) => {
      if (nodeIds.has(t)) lines.push(`  ${safe(n.sourceBlockId)} -->|"${label(n.name)}"| ${safe(t)}`);
    });
  }
  return lines.join("\n");
}
