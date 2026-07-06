import { nowIso } from "@/data/ids";
import { nodesOfType, type GraphIndex, type NodeType } from "@/lib/graph";
import type { ImpactScenario, ImpactTargetStage, ScenarioType } from "./impactTypes";

function find(index: GraphIndex, types: NodeType[], kw: string[]): string[] {
  const out: string[] = [];
  for (const t of types) {
    for (const n of nodesOfType(index, t)) {
      const hay = `${n.sourceId} ${n.label} ${n.title}`.toLowerCase();
      if (kw.some((k) => hay.includes(k))) out.push(n.id);
    }
  }
  return out;
}

function first(index: GraphIndex, types: NodeType[], kw: string[]): string[] {
  const ids = find(index, types, kw);
  return ids.length ? [ids[0]] : [];
}

interface Spec {
  key: string;
  title: string;
  description: string;
  scenarioType: ScenarioType;
  targetStage: ImpactTargetStage;
  summary: string;
  sources: (index: GraphIndex) => string[];
}

const SPECS: Spec[] = [
  {
    key: "remove_light_sensor",
    title: "Remove light sensor from Rev 0.1",
    description: "Defer the light sensor and its telemetry, firmware, tests and constraints.",
    scenarioType: "change_sensor_scope",
    targetStage: "expert_review",
    summary: "Defer the light sensor from Rev 0.1 (light is not core).",
    sources: (i) => first(i, ["block", "connector"], ["light", "lux"]),
  },
  {
    key: "change_esp32",
    title: "Change ESP32 module",
    description: "Swap the ESP32-class module for a different part.",
    scenarioType: "replace_component",
    targetStage: "pcb_prep",
    summary: "Replace the ESP32 module (affects mapping, footprint, pins, antenna, firmware target, power).",
    sources: (i) => first(i, ["block", "connector"], ["esp32", "mcu", "wifi"]),
  },
  {
    key: "change_soil_adc_pin",
    title: "Change soil ADC pin",
    description: "Move the soil ADC to a different GPIO.",
    scenarioType: "change_pin",
    targetStage: "pcb_prep",
    summary: "Change the soil ADC pin (must remain ADC1-compatible with Wi-Fi active).",
    sources: (i) => {
      const pin = find(i, ["pin"], ["soil", "adc"]);
      return pin.length ? [pin[0]] : first(i, ["block", "connector"], ["soil"]);
    },
  },
  {
    key: "add_battery_charger",
    title: "Add battery charger",
    description: "Add a battery + charger to the power architecture.",
    scenarioType: "add_artifact",
    targetStage: "expert_review",
    summary: "Add a battery charger (conflicts with the USB-first MVP strategy).",
    sources: (i) => [...first(i, ["block", "connector"], ["usb"]), ...first(i, ["decision"], ["battery", "power"]), ...first(i, ["power_rail"], ["3v3", "rail"])],
  },
  {
    key: "change_soil_connector",
    title: "Change soil probe connector",
    description: "Change the soil probe connector part/footprint.",
    scenarioType: "replace_component",
    targetStage: "pcb_prep",
    summary: "Change the soil probe connector (affects footprint, cable exit, strain relief, PCB, QA).",
    sources: (i) => first(i, ["connector", "block"], ["soil"]),
  },
  {
    key: "remove_debug_header",
    title: "Remove debug header",
    description: "Remove the UART/programming/debug header.",
    scenarioType: "remove_artifact",
    targetStage: "pcb_bringup",
    summary: "Remove the debug/programming header (blocks bring-up and pilot).",
    sources: (i) => first(i, ["block", "connector"], ["debug", "uart", "program", "header"]),
  },
  {
    key: "change_telemetry_field",
    title: "Change telemetry payload field",
    description: "Change a telemetry payload field's meaning/type.",
    scenarioType: "change_firmware_payload",
    targetStage: "pcb_bringup",
    summary: "Change a telemetry payload field (bump the contract version).",
    sources: (i) => {
      const soil = find(i, ["telemetry_field"], ["soil"]);
      return soil.length ? [soil[0]] : first(i, ["telemetry_field"], ["status", "raw"]);
    },
  },
  {
    key: "change_enclosure_mounting",
    title: "Change enclosure mounting style",
    description: "Change how the device mounts (affects clearances and airflow).",
    scenarioType: "change_enclosure_constraint",
    targetStage: "greenhouse_test",
    summary: "Change the enclosure mounting style (affects antenna, airflow, cable access, light).",
    sources: (i) => first(i, ["mechanical_constraint"], ["mount", "enclosure", "airflow"]),
  },
  {
    key: "add_wireless_pods",
    title: "Add wireless smart pods (mark required)",
    description: "Mark wireless smart pods as required for Rev 0.1.",
    scenarioType: "add_artifact",
    targetStage: "expert_review",
    summary: "Mark wireless smart pods as required (deferred beyond Rev 0.1 — scope violation).",
    sources: (i) => [...first(i, ["block", "connector"], ["pod", "esp32", "wifi"]), ...first(i, ["decision"], ["pod", "wireless"])],
  },
  {
    key: "change_regulator",
    title: "Accept expert feedback requiring regulator change",
    description: "Accept feedback that requires changing the regulator.",
    scenarioType: "expert_feedback_action",
    targetStage: "pcb_prep",
    summary: "Change the regulator per expert feedback (revision change + verification required).",
    sources: (i) => [...first(i, ["block", "connector"], ["regulator", "ldo", "3v3"]), ...first(i, ["expert_feedback"], ["regulator", "power"])],
  },
];

export function buildPredefinedScenarios(index: GraphIndex): ImpactScenario[] {
  const now = nowIso();
  return SPECS.map((s) => ({
    id: s.key,
    title: s.title,
    description: s.description,
    scenarioType: s.scenarioType,
    sourceNodeIds: s.sources(index),
    proposedChangeSummary: s.summary,
    targetStage: s.targetStage,
    createdAt: now,
  }));
}
