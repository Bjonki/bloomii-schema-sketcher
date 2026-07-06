import type { Project } from "@/types/schema";
import type { HardwareRequirement } from "@/lib/traceability";
import type { PcbConstraint } from "@/lib/pcb";
import type { TestPlan } from "@/lib/testing";
import { deriveSummary, deriveTitle } from "./expertReviewParser";
import type { FeedbackCategory, FeedbackSeverity, FeedbackType } from "./expertReviewTypes";

/**
 * Deterministic keyword-based classifier for expert feedback. Assigns a
 * category, severity and feedback type, and suggests links to blocks,
 * components, requirements, PCB constraints, firmware modules, telemetry fields
 * and tests. No external APIs — pure lexical heuristics.
 */

export interface ExpertReviewContext {
  project: Project;
  requirements: HardwareRequirement[];
  pcbConstraints: PcbConstraint[];
  testPlan: TestPlan;
  currentRevisionId: string;
}

export interface FeedbackClassification {
  title: string;
  summary: string;
  category: FeedbackCategory;
  severity: FeedbackSeverity;
  feedbackType: FeedbackType;
  relatedBlockIds: string[];
  relatedComponentIds: string[];
  relatedNetIds: string[];
  relatedRequirementIds: string[];
  relatedPcbConstraintIds: string[];
  relatedFirmwareModuleIds: string[];
  relatedTelemetryFieldIds: string[];
  relatedTestCaseIds: string[];
}

// ---------- keyword maps ----------

const CATEGORY_KEYWORDS: Record<FeedbackCategory, string[]> = {
  safety: ["mains", "shock", "electrocution", "fire", "unsafe", "hazard", "safety"],
  compliance: ["ce", "rohs", "red directive", "weee", "certification", "certify", "emc", "radio approval"],
  scope: ["battery", "solar", "relay", "valve", "automation", "camera", "ph sensor", "ec sensor", "co2", "co₂", "actuator"],
  power: ["regulator", "3.3v", "3v3", "brownout", "usb-c", "usb c", "cc resistor", "decoupling", "fuse", "voltage drop", "ldo", "current budget"],
  esp32_mcu: ["esp32", "wroom", "wrover", "strapping pin", "adc2", "mcu", "boot pin", "gpio0"],
  rf_antenna: ["antenna", "keepout", "keep-out", "wi-fi", "wifi", "rssi", "rf ", " rf", "ground plane under"],
  sensor_soil: ["soil", "capacitive probe", "moisture", "probe", "adc", "analog front"],
  sensor_temp_humidity: ["sht", "humidity", "condensation", "airflow", "self-heating", "self heating", "temperature sensor", "temp/rh", "rh sensor"],
  sensor_light: ["bh1750", "veml7700", "light sensor", "lux", "optical window", "ambient light"],
  connector: ["connector", "jst", "screw terminal", "strain relief", "corrosion", "waterproof connector", "molex"],
  enclosure: ["enclosure", "splash", "ip54", "ip rating", "vent", "window", "gasket", "housing"],
  firmware: ["firmware", "reconnect", "watchdog", "ota", "driver", "library", "sampling interval", "retry", "debounce"],
  telemetry: ["telemetry", "payload", "json", "freshness", "offline handling", "backend", "mqtt", "http endpoint"],
  debug_test: ["debug header", "jtag", "swd", "programming header", "test point", "serial log"],
  bom_component: ["mpn", "part number", "alternative part", "substitute", "availability", "lead time", "in stock", "sourcing"],
  pcb_layout: ["trace", "ground plane", "layer stack", "routing", "via", "copper pour", "placement", "clearance"],
  manufacturability: ["footprint", "assembly", "dfm", "silkscreen", "pick and place", "pick-and-place", "panelize", "reflow"],
  documentation: ["document", "clarify", "add a note", "unclear", "spec sheet", "datasheet reference"],
  unknown: [],
};

/** Tie-break priority (earlier wins on equal keyword score). */
const CATEGORY_ORDER: FeedbackCategory[] = [
  "safety",
  "compliance",
  "scope",
  "power",
  "esp32_mcu",
  "rf_antenna",
  "sensor_soil",
  "sensor_temp_humidity",
  "sensor_light",
  "connector",
  "enclosure",
  "firmware",
  "telemetry",
  "debug_test",
  "bom_component",
  "pcb_layout",
  "manufacturability",
  "documentation",
];

const CRITICAL_KEYWORDS = ["will fail", "unsafe", "must fix", "must be fixed", "blocker", "cannot manufacture", "wrong footprint", "regulator undersized", "antenna invalid", "mains", "short circuit", "not safe"];
const MAJOR_KEYWORDS = ["likely issue", "high risk", "needs redesign", "not robust", "will not work reliably", "significant issue"];
const WARNING_KEYWORDS = ["consider", "should", "risk", "may ", "might", "recommend"];
const SUGGESTION_KEYWORDS = ["could", "optional", "future", "nice to have", "minor"];

// ---------- linking maps ----------

const BLOCK_KEYWORDS: { keywords: string[]; blockIds: string[] }[] = [
  { keywords: ["usb-c", "usb c", "cc resistor", "vbus"], blockIds: ["usb_power", "usb_protection"] },
  { keywords: ["regulator", "3.3v", "3v3", "ldo", "brownout"], blockIds: ["regulator"] },
  { keywords: ["esp32", "wroom", "antenna", "keepout", "wi-fi", "wifi", "rssi", "strapping", "adc2"], blockIds: ["esp32"] },
  { keywords: ["sht", "humidity", "temperature", "temp/rh", "rh sensor", "condensation"], blockIds: ["temp_humidity"] },
  { keywords: ["bh1750", "veml7700", "light sensor", "optical"], blockIds: ["light_sensor"] },
  { keywords: ["soil", "probe", "moisture", "capacitive"], blockIds: ["soil_connector", "soil_protection"] },
  { keywords: ["debug", "jtag", "swd", "programming header", "test point"], blockIds: ["debug_header", "test_points"] },
  { keywords: ["i2c", "pull-up", "pullup"], blockIds: ["i2c_pullups"] },
  { keywords: ["status led", "led"], blockIds: ["status_led"] },
  { keywords: ["button", "pair", "reset button"], blockIds: ["button"] },
];

const CATEGORY_REQUIREMENTS: Partial<Record<FeedbackCategory, string[]>> = {
  power: ["REQ-PWR-001", "REQ-PWR-002"],
  esp32_mcu: ["REQ-CONN-001"],
  rf_antenna: ["REQ-CONN-001", "REQ-CONN-002"],
  sensor_temp_humidity: ["REQ-TH-001", "REQ-TH-002"],
  sensor_soil: ["REQ-SOIL-001", "REQ-SOIL-002"],
  sensor_light: ["REQ-LIGHT-001"],
  connector: ["REQ-ENV-003"],
  enclosure: ["REQ-ENV-001", "REQ-ENV-005"],
  firmware: ["REQ-FW-001", "REQ-FW-002"],
  telemetry: ["REQ-TEL-001", "REQ-TEL-002"],
  debug_test: ["REQ-DBG-001", "REQ-DBG-002"],
  manufacturability: ["REQ-MFG-001"],
  compliance: ["REQ-EXCL-004"],
  scope: ["REQ-EXCL-001", "REQ-EXCL-004", "REQ-EXCL-006"],
};

const CATEGORY_PCB: Partial<Record<FeedbackCategory, string[]>> = {
  rf_antenna: ["pcb_antenna_keepout"],
  esp32_mcu: ["pcb_antenna_keepout", "pcb_esp32_decoupling"],
  power: ["pcb_esp32_decoupling"],
  sensor_soil: ["pcb_soil_analog_protection", "pcb_soil_adc1"],
  sensor_temp_humidity: ["pcb_temp_heat", "pcb_temp_airflow"],
  sensor_light: ["pcb_light_optical"],
  connector: ["pcb_soil_connector_edge"],
  debug_test: ["pcb_debug_access", "pcb_test_points"],
  manufacturability: ["pcb_silkscreen", "pcb_device_label"],
  enclosure: ["pcb_usbc_water", "pcb_board_zones"],
};

const CATEGORY_TESTS: Partial<Record<FeedbackCategory, string[]>> = {
  power: ["tc_p_3v3", "tc_p_usb5v"],
  esp32_mcu: ["tc_p_flash", "tc_p_boot"],
  rf_antenna: ["tc_m_rssi", "tc_g_rssi"],
  sensor_temp_humidity: ["tc_m_temp_ref", "tc_p_temp"],
  sensor_soil: ["tc_m_soil_drywet", "tc_p_soil_probe"],
  sensor_light: ["tc_m_light", "tc_e_light_window"],
  connector: ["tc_e_strain", "tc_r_probe_swap"],
  enclosure: ["tc_e_splash", "tc_e_condensation"],
  firmware: ["tc_p_wifi", "tc_g_restart"],
  telemetry: ["tc_m_telemetry", "tc_g_freshness"],
  debug_test: ["tc_p_testpoints", "tc_p_flash"],
};

const CATEGORY_FIRMWARE: Partial<Record<FeedbackCategory, string[]>> = {
  firmware: ["fw_main", "fw_wifi_manager"],
  esp32_mcu: ["fw_main", "fw_config"],
  sensor_temp_humidity: ["fw_sensors_temp_humidity"],
  sensor_soil: ["fw_sensors_soil"],
  sensor_light: ["fw_sensors_light"],
  telemetry: ["fw_telemetry_client"],
  rf_antenna: ["fw_wifi_manager"],
};

const CATEGORY_TELEMETRY: Partial<Record<FeedbackCategory, string[]>> = {
  sensor_temp_humidity: ["temperature_c", "humidity_percent"],
  sensor_soil: ["soil_moisture_raw", "soil_moisture_status"],
  sensor_light: ["light_level_raw", "light_status"],
  rf_antenna: ["signal_strength", "connectivity_status"],
  telemetry: ["payload_version", "received_at"],
};

// ---------- helpers ----------

function countHits(hay: string, keywords: string[]): number {
  let n = 0;
  for (const k of keywords) if (hay.includes(k)) n += 1;
  return n;
}

function classifyCategory(hay: string): FeedbackCategory {
  let best: FeedbackCategory = "unknown";
  let bestScore = 0;
  for (const cat of CATEGORY_ORDER) {
    const score = countHits(hay, CATEGORY_KEYWORDS[cat]);
    if (score > bestScore) {
      best = cat;
      bestScore = score;
    }
  }
  return best;
}

function classifySeverity(hay: string, feedbackType: FeedbackType): FeedbackSeverity {
  if (CRITICAL_KEYWORDS.some((k) => hay.includes(k))) return "critical";
  if (MAJOR_KEYWORDS.some((k) => hay.includes(k))) return "major";
  if (WARNING_KEYWORDS.some((k) => hay.includes(k))) return "warning";
  if (SUGGESTION_KEYWORDS.some((k) => hay.includes(k))) return "suggestion";
  if (feedbackType === "required_change") return "major";
  if (feedbackType === "question") return "info";
  if (feedbackType === "optional_improvement" || feedbackType === "defer_suggestion") return "suggestion";
  return "info";
}

function classifyType(hay: string, raw: string): FeedbackType {
  if (raw.trim().endsWith("?") || /^\s*(question|q)\s*[:\-]/i.test(raw)) return "question";
  if (/(remove|drop|delete|get rid of|take out)\b/.test(hay)) return "removal_suggestion";
  if (/(defer|postpone|future revision|post-mvp|later revision|next revision)\b/.test(hay)) return "defer_suggestion";
  if (/(must|required|cannot|can't|do not|don't|shall|has to|needs to be)\b/.test(hay)) return "required_change";
  if (/(add a test|should be tested|test this|verify|measure|validate that|test point)\b/.test(hay)) return "test_recommendation";
  if (/(document|clarify|add a note|unclear|note in the)\b/.test(hay)) return "documentation_note";
  if (/(risk|could fail|may fail|might fail|reliability|failure mode)\b/.test(hay)) return "risk";
  if (/(consider|recommend|suggest|should)\b/.test(hay)) return "recommendation";
  if (/(could|optional|nice to have)\b/.test(hay)) return "optional_improvement";
  if (/(issue|problem|wrong|incorrect|invalid)\b/.test(hay)) return "issue";
  return "recommendation";
}

function linkBlocks(hay: string, ctx: ExpertReviewContext): string[] {
  const ids = new Set<string>();
  for (const { keywords, blockIds } of BLOCK_KEYWORDS) {
    if (keywords.some((k) => hay.includes(k))) for (const id of blockIds) ids.add(id);
  }
  return [...ids].filter((id) => ctx.project.blocks.some((b) => b.id === id));
}

function linkRequirements(category: FeedbackCategory, ctx: ExpertReviewContext): string[] {
  const codes = CATEGORY_REQUIREMENTS[category] ?? [];
  return ctx.requirements.filter((r) => codes.includes(r.requirementCode)).map((r) => r.id);
}

// ---------- main ----------

export function classifyFeedback(rawText: string, ctx: ExpertReviewContext): FeedbackClassification {
  const hay = rawText.toLowerCase();
  const feedbackType = classifyType(hay, rawText);
  const category = classifyCategory(hay);
  const severity = classifySeverity(hay, feedbackType);

  const relatedBlockIds = linkBlocks(hay, ctx);
  const relatedComponentIds = ctx.project.bom.filter((c) => relatedBlockIds.includes(c.blockId)).map((c) => c.id);
  const relatedPcbConstraintIds = (CATEGORY_PCB[category] ?? []).filter((id) => ctx.pcbConstraints.some((p) => p.id === id));
  const relatedTestCaseIds = (CATEGORY_TESTS[category] ?? []).filter((id) => ctx.testPlan.testCases.some((t) => t.id === id));
  const relatedRequirementIds = linkRequirements(category, ctx);
  const relatedFirmwareModuleIds = CATEGORY_FIRMWARE[category] ?? [];
  const relatedTelemetryFieldIds = CATEGORY_TELEMETRY[category] ?? [];

  return {
    title: deriveTitle(rawText),
    summary: deriveSummary(rawText),
    category,
    severity,
    feedbackType,
    relatedBlockIds,
    relatedComponentIds,
    relatedNetIds: [],
    relatedRequirementIds,
    relatedPcbConstraintIds,
    relatedFirmwareModuleIds,
    relatedTelemetryFieldIds,
    relatedTestCaseIds,
  };
}
