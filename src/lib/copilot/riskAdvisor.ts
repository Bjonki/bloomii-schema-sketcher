import type { Project, ValidationResult } from "@/types/schema";
import type { CopilotActionCard, CopilotResponse } from "./copilotTypes";
import { blockText, findBlock, hasBlock, makeAction, makeCard } from "./templates";

interface RiskTemplate {
  id: string;
  title: string;
  weight: number;
  appliesIf: (project: Project) => boolean;
  why: string;
  check: string;
  ask: string;
  mitigation: string;
}

const CANONICAL_RISKS: RiskTemplate[] = [
  {
    id: "wifi",
    title: "Greenhouse Wi-Fi reliability",
    weight: 10,
    appliesIf: (p) => hasBlock(p, "esp32"),
    why: "If the device can't stay connected, the core remote-monitoring promise fails.",
    check: "Real greenhouse RSSI, reconnect behaviour, and telemetry gaps over days.",
    ask: "Is the antenna/module adequate for a metal/glass greenhouse at the expected range?",
    mitigation: "Log RSSI, buffer + retry in firmware, guide router placement, test on-site early.",
  },
  {
    id: "humidity",
    title: "Humidity / condensation damaging sensors",
    weight: 9,
    appliesIf: (p) => hasBlock(p, "temp_humidity"),
    why: "Condensation can corrode or bias sensors and erode user trust.",
    check: "Overnight condensation behaviour and recovery of the temp/RH sensor.",
    ask: "Is the chosen sensor + protection appropriate for sustained high humidity?",
    mitigation: "Robust sensor choice, vented+protected exposure, conformal/enclosure design.",
  },
  {
    id: "temp_bias",
    title: "Temperature biased by sun / enclosure heat",
    weight: 9,
    appliesIf: (p) => hasBlock(p, "temp_humidity"),
    why: "False high-temperature alerts destroy trust fast.",
    check: "Direct-sun readings vs a reference; proximity to regulator/MCU heat.",
    ask: "Where should the sensor sit to read greenhouse air, not enclosure heat?",
    mitigation: "Sensor zoning, airflow, shielding, keep away from heat sources.",
  },
  {
    id: "soil_var",
    title: "Soil moisture varies by soil type",
    weight: 8,
    appliesIf: (p) => hasBlock(p, "soil_connector"),
    why: "Absolute moisture claims will mislead across different soils/pots.",
    check: "Wet/dry categories across a few soil types with the chosen probe.",
    ask: "What calibration/wording keeps guidance honest across soils?",
    mitigation: "Category-based output (wet/good/drying/dry), conservative copy, pilot calibration.",
  },
  {
    id: "power",
    title: "ESP32 power stability during Wi-Fi peaks",
    weight: 8,
    appliesIf: (p) => hasBlock(p, "regulator"),
    why: "Brownouts/resets during transmit cause data gaps and reboots.",
    check: "Regulator behaviour under ~500 mA Wi-Fi bursts; bulk cap sizing.",
    ask: "Is the regulator + decoupling sized for ESP32 peak current?",
    mitigation: "Size regulator + bulk/decoupling caps for burst current.",
  },
  {
    id: "debug",
    title: "Weak debug / test access",
    weight: 6,
    appliesIf: (p) => !hasBlock(p, "debug_header") || p.testPoints.length < 6,
    why: "Without UART + test points, pilot bring-up and field debugging stall.",
    check: "Programming header, UART logs, and test points for key rails/signals.",
    ask: "Are debug and test access sufficient for a 5–10 board pilot?",
    mitigation: "Expose UART/EN/IO0 header and add the required test points.",
  },
  {
    id: "antenna",
    title: "Antenna placement",
    weight: 7,
    appliesIf: (p) => hasBlock(p, "esp32"),
    why: "Copper/metal/cables near the antenna wreck Wi-Fi range.",
    check: "Antenna keepout vs copper pour, cables, battery, wet surfaces.",
    ask: "Is the module keepout respected in the intended enclosure?",
    mitigation: "Board-edge antenna, ground-plane cutout, follow the module datasheet.",
  },
  {
    id: "connector",
    title: "Connector corrosion / strain",
    weight: 6,
    appliesIf: (p) => hasBlock(p, "soil_connector"),
    why: "Wet, wiggled probe connectors fail and generate support load.",
    check: "Wet-handling durability and strain relief of the probe connector.",
    ask: "What connector survives repeated wet plugging in a greenhouse?",
    mitigation: "Waterproof connector, strain relief, optional switched probe power.",
  },
  {
    id: "light",
    title: "Light sensor interpretation",
    weight: 4,
    appliesIf: (p) => hasBlock(p, "light_sensor"),
    why: "Users may over-trust relative lux as plant-grade light.",
    check: "Saturation in direct sun; wording in the app.",
    ask: "Should light stay in Rev 0.1, and how do we caveat it?",
    mitigation: "Treat as context only, no PAR/PPFD claims; defer if enclosure is hard.",
  },
  {
    id: "battery",
    title: "Battery complexity if added too early",
    weight: 5,
    appliesIf: (p) => {
      const b = findBlock(p, "battery_sense");
      return !!b && b.status === "required";
    },
    why: "Charging, safety, certification and enclosure complexity can stall Rev 0.1.",
    check: "Whether battery is actually needed vs USB power access on-site.",
    ask: "Can we stay USB-first and validate battery separately?",
    mitigation: "USB-first main board; optional sense footprint; separate battery prototype.",
  },
];

/** Explain the top risks (default 5), merged with the project risk register. */
export function generateTopRisks(project: Project, validation: ValidationResult[], limit = 5): CopilotResponse {
  const criticalCount = validation.filter((v) => v.severity === "critical" || v.severity === "error").length;
  const applicable = CANONICAL_RISKS.filter((r) => r.appliesIf(project))
    .sort((a, b) => b.weight - a.weight)
    .slice(0, limit);

  const lines: string[] = ["## Top risks", ""];
  if (criticalCount > 0) {
    lines.push(`> Validation currently shows **${criticalCount} critical/error** finding(s). Resolve those first — they can dominate these risks.`, "");
  }

  applicable.forEach((r, i) => {
    lines.push(
      `### ${i + 1}. ${r.title}`,
      `- **Why it matters:** ${r.why}`,
      `- **What to check:** ${r.check}`,
      `- **Ask the expert:** ${r.ask}`,
      `- **Suggested mitigation:** ${r.mitigation}`,
      "",
    );
  });

  // Offer to record the top risks into the register if missing, and to add a review question.
  const actions: CopilotActionCard[] = [];
  const registerTitles = new Set(project.risks.map((r) => r.title.toLowerCase()));
  for (const r of applicable) {
    if (!registerTitles.has(r.title.toLowerCase())) {
      actions.push(
        makeCard({
          title: `Add "${r.title}" to risk register`,
          description: r.mitigation,
          severity: "suggestion",
          actionType: "add_risk",
          relatedBlockIds: [],
          action: makeAction({
            actionType: "add_risk",
            risk: { title: r.title, description: r.why, severity: r.weight >= 8 ? "high" : "medium", mitigation: r.mitigation },
          }),
        }),
      );
    }
  }

  // Antenna keepout note action if the ESP32 lacks one.
  const esp = findBlock(project, "esp32");
  if (esp && !/antenna|keepout/i.test(blockText(esp))) {
    actions.push(
      makeCard({
        title: "Add antenna keepout note to ESP32",
        description: "Document RF keepout: no copper/metal/cables under or beside the antenna.",
        severity: "warning",
        actionType: "add_note",
        relatedBlockIds: [esp.id],
        action: makeAction({ actionType: "add_note", blockId: esp.id, note: "Antenna keepout: no copper pour, ground-plane cutout, keep cables/metal/wet surfaces away; follow module datasheet." }),
      }),
    );
  }

  actions.push(
    makeCard({
      title: "Add a review question about the top risk",
      description: applicable[0]?.ask ?? "Ask the expert about the biggest risk.",
      severity: "suggestion",
      actionType: "add_review_question",
      relatedBlockIds: [],
      action: makeAction({ actionType: "add_review_question", question: applicable[0]?.ask ?? "What is most likely to fail in a humid greenhouse?" }),
    }),
  );

  lines.push("---", "_Copilot is a deterministic reviewer. Not manufacturing-ready; confirm with a qualified engineer._");
  return { intent: "top_risks", content: lines.join("\n"), relatedBlockIds: [], relatedNetIds: [], actions };
}
