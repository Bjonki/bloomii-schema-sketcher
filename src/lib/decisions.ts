import { genId } from "@/data/ids";
import type { Block, Project } from "@/types/schema";

export interface ApplyDecisionResult {
  project: Project;
  message: string;
}

/**
 * Apply a decision's recommendation to the project. Pure: returns a new project
 * plus a human-readable message. Safe, bounded mutations only — no complex
 * electrical design changes. Marks the decision as "decided".
 */
export function applyDecision(project: Project, decisionId: string): ApplyDecisionResult {
  const decision = project.decisions.find((d) => d.id === decisionId);
  if (!decision) return { project, message: "Decision not found." };

  let blocks = project.blocks;
  let reviewQuestions = project.reviewQuestions;
  let message = "Recorded decision.";

  const setStatus = (blockId: string, status: Block["status"]) => {
    blocks = blocks.map((b) => (b.id === blockId ? { ...b, status } : b));
  };
  const requireBlock = (blockId: string) => {
    blocks = blocks.map((b) => (b.id === blockId && b.status !== "excluded" ? { ...b, status: "required" } : b));
  };
  const addNote = (blockId: string, note: string) => {
    blocks = blocks.map((b) => {
      if (b.id !== blockId) return b;
      const existing = b.notes ?? "";
      return existing.includes(note) ? b : { ...b, notes: `${existing}${existing ? " " : ""}${note}`.trim() };
    });
  };

  switch (decisionId) {
    case "power_model":
      requireBlock("usb_power");
      requireBlock("usb_protection");
      requireBlock("regulator");
      message = "USB-first: USB-C, protection and 3.3V regulator marked required.";
      break;
    case "battery_charger":
      setStatus("battery_sense", "deferred");
      message = "Battery charger deferred; battery sense footprint marked deferred.";
      break;
    case "mcu_choice":
      addNote("esp32", "Use a pre-certified ESP32-class module to lower RF/certification risk.");
      message = "Added the certified-module note to the ESP32 block.";
      break;
    case "connectivity":
      addNote("esp32", "Wi-Fi first; optional BLE setup later; test RSSI in real greenhouses.");
      message = "Added the Wi-Fi-first connectivity note to the ESP32 block.";
      break;
    case "soil_probe":
      requireBlock("soil_connector");
      requireBlock("soil_protection");
      message = "One wired soil probe: connector and analog protection/filter marked required.";
      break;
    case "wireless_pods":
      message = "Wireless smart pods deferred (no pod blocks are in the design).";
      break;
    case "light_sensor":
      blocks = blocks.map((b) => (b.id === "light_sensor" && b.status !== "excluded" ? { ...b, status: "optional", priority: "should" } : b));
      message = "Light sensor kept optional (should-have) — include if simple.";
      break;
    case "temp_rh_placement":
      blocks = blocks.map((b) => (b.id === "temp_humidity" ? { ...b, zone: "sensor" } : b));
      addNote("temp_humidity", "Place in the sensor exposure zone, away from regulator/MCU heat; ensure airflow.");
      message = "Temp/RH placement note added and moved to the sensor zone.";
      break;
    case "soil_connector":
      if (!reviewQuestions.some((q) => /connector/i.test(q.question))) {
        reviewQuestions = [...reviewQuestions, { id: genId("q"), question: "What soil-probe connector survives repeated wet plugging in a greenhouse?", relatedBlockIds: ["soil_connector"] }];
      }
      message = "Added an expert-review question about the soil-probe connector.";
      break;
    case "automation_outputs":
    case "ph_ec_co2": {
      const kw = decisionId === "automation_outputs" ? /automation|actuator|relay|valve|fan|grow light/i : /\bph\b|\bec\b|co2|co₂/i;
      let excluded = 0;
      blocks = blocks.map((b) => {
        const text = `${b.name} ${b.description ?? ""} ${b.notes ?? ""}`;
        if (kw.test(text) && b.status !== "excluded") {
          excluded += 1;
          return { ...b, status: "excluded" as const };
        }
        return b;
      });
      message = excluded > 0 ? `Excluded ${excluded} matching block(s).` : "Confirmed out of scope (no matching blocks present).";
      break;
    }
    case "enclosure_ip":
      addNote("enclosure_notes", "Prototype: practical splash/humidity resistance. Commercial target: IP54+.");
      message = "Added the IP-target note to the enclosure block.";
      break;
  }

  const decisions = project.decisions.map((d) => (d.id === decisionId ? { ...d, status: "decided" as const } : d));
  return { project: { ...project, blocks, reviewQuestions, decisions }, message };
}
