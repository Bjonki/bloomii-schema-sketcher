import type { BlockCategory, BlockStatus, DecisionStatus, Priority, RiskLevel, Zone } from "@/types/schema";
import {
  BLOCK_SPECS,
  EXCLUSION_TARGETS,
  KEYWORD_DEFS,
  NEGATION_CUES,
  type DetectionKind,
} from "./keywordMaps";

/**
 * Brief Importer — deterministic, transparent parser.
 *
 * Turns a pasted hardware architecture brief into a structured, reviewable
 * proposal: what it detected, what it assumed, and what it is unsure about.
 * v1 is fully local (no API). A `BriefParserProvider` interface lets an LLM
 * provider supplement this later without changing the rest of the app.
 *
 * Everything produced here is a *candidate for expert review* — not a
 * manufacturing decision.
 */

export type ProposedStatus = "required" | "optional" | "deferred" | "excluded";

export interface Detection {
  id: string;
  kind: DetectionKind | "exclusion";
  key: string;
  label: string;
  confidence: number;
  snippet: string;
  proposal: string;
  status: ProposedStatus;
}

export interface ParsedBlock {
  id: string;
  name: string;
  category: BlockCategory;
  zone: Zone;
  status: BlockStatus;
  priority: Priority;
  riskLevel: RiskLevel;
  notes: string;
  candidateComponents: string[];
  detectionKey: string;
}

export interface ParsedExclusion {
  id: string;
  key: string;
  label: string;
  snippet: string;
}

export interface ParsedRisk {
  id: string;
  title: string;
  severity: RiskLevel;
  description: string;
  mitigation: string;
}

export interface ParsedDecision {
  id: string;
  title: string;
  category: string;
  currentRecommendation: string;
  status: DecisionStatus;
  whyItMatters: string;
  riskLevel: RiskLevel;
  smallestTest: string;
}

export interface ParsedSummary {
  requiredBlocks: string[];
  optionalDeferred: string[];
  exclusions: string[];
  risks: string[];
  missingRecommended: string[];
  ambiguities: string[];
}

export interface ParsedBrief {
  sourceText: string;
  providerName: string;
  detections: Detection[];
  assumptions: string[];
  warnings: string[];
  blocks: ParsedBlock[];
  exclusions: ParsedExclusion[];
  risks: ParsedRisk[];
  decisions: ParsedDecision[];
  summary: ParsedSummary;
}

/** Provider abstraction — v1 is rule-based; an LLM provider can be added later. */
export interface BriefParserProvider {
  name: string;
  parse(text: string): ParsedBrief;
}

// ---------- low-level matching helpers ----------

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Match a literal phrase with word-ish boundaries so short tokens don't over-match. */
function compilePattern(phrase: string): RegExp {
  return new RegExp(`(?<![a-z0-9])${escapeRegExp(phrase)}(?![a-z0-9])`, "i");
}

interface MatchHit {
  index: number;
  length: number;
}

function firstHit(lowerText: string, patterns: string[]): MatchHit | null {
  let best: MatchHit | null = null;
  for (const p of patterns) {
    const m = compilePattern(p).exec(lowerText);
    if (m && (best === null || m.index < best.index)) best = { index: m.index, length: m[0].length };
  }
  return best;
}

/** A trimmed, whitespace-collapsed snippet of the original text around an index. */
function snippetAround(source: string, index: number, length: number, pad = 46): string {
  const start = Math.max(0, index - pad);
  const end = Math.min(source.length, index + length + pad);
  let s = source.slice(start, end).replace(/\s+/g, " ").trim();
  if (start > 0) s = `…${s}`;
  if (end < source.length) s = `${s}…`;
  return s;
}

/** Split into rough sentences for negation-scoped exclusion detection. */
function sentences(text: string): string[] {
  return text
    .split(/[.;\n\r•]+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

function has(lowerText: string, patterns: string[]): boolean {
  return firstHit(lowerText, patterns) !== null;
}

// ---------- rule data ----------

interface EnvRiskSpec {
  triggers: string[]; // detection keys
  title: string;
  severity: RiskLevel;
  description: string;
  mitigation: string;
}

const ENV_RISKS: EnvRiskSpec[] = [
  {
    triggers: ["greenhouse", "env_humidity", "humidity", "condensation"],
    title: "Humidity / condensation exposure",
    severity: "high",
    description: "High humidity and condensation can damage sensors and electronics and bias humidity readings.",
    mitigation: "Conformal coat, choose a robust sensor, design enclosure venting + condensation management, run condensation tests.",
  },
  {
    triggers: ["weak_wifi"],
    title: "Weak greenhouse Wi-Fi",
    severity: "high",
    description: "Poor Wi-Fi can break the core remote-monitoring promise.",
    mitigation: "Log RSSI, test in real greenhouses, buffer + retry in firmware, consider antenna placement.",
  },
  {
    triggers: ["sunlight", "temp_swings"],
    title: "Sun / thermal bias on temperature",
    severity: "high",
    description: "Direct sun and enclosure heat can bias temperature readings and cause false alerts.",
    mitigation: "Shade/vent the sensor zone, provide airflow, add placement guidance and sensor zoning.",
  },
  {
    triggers: ["dust", "insects", "splashes", "outdoor"],
    title: "Ingress (dust / insects / splashes)",
    severity: "medium",
    description: "Dust, insects and splashes can foul openings, connectors and optical windows.",
    mitigation: "Target IP54+, filtered vents, protected optical window, waterproof external connectors.",
  },
  {
    triggers: ["uv"],
    title: "UV degradation of enclosure",
    severity: "medium",
    description: "Prolonged UV can embrittle plastics and fade labels.",
    mitigation: "Use UV-tolerant materials; validate label durability.",
  },
];

/** Blocks Bloomii recommends; each satisfied() decides if it's already covered. */
interface RecommendedSpec {
  label: string;
  satisfied: (ids: Set<string>, keys: Set<string>) => boolean;
  onlyIf?: (keys: Set<string>) => boolean;
}

const RECOMMENDED: RecommendedSpec[] = [
  { label: "Programming / debug header", satisfied: (ids) => ids.has("debug_header") },
  { label: "Test points", satisfied: (ids) => ids.has("test_points") },
  { label: "I2C pull-ups", satisfied: (ids) => ids.has("i2c_pullups"), onlyIf: (keys) => keys.has("i2c") || keys.has("temp_humidity_present") },
  { label: "Soil analog protection / filter", satisfied: (ids) => ids.has("soil_protection"), onlyIf: (keys) => keys.has("soil_present") },
  { label: "USB-C CC resistor note", satisfied: (ids) => ids.has("usb_power"), onlyIf: (keys) => keys.has("usb_present") },
  { label: "Antenna keepout note", satisfied: (ids) => ids.has("antenna_note"), onlyIf: (keys) => keys.has("wifi") || keys.has("esp32") || keys.has("antenna") },
  { label: "Temp/RH exposure note", satisfied: (ids) => ids.has("temp_humidity") || ids.has("sensor_zone_note") },
  { label: "Light exposure note", satisfied: (ids) => ids.has("light_sensor"), onlyIf: (keys) => keys.has("light_present") },
  { label: "Enclosure notes", satisfied: (ids) => ids.has("enclosure_notes") },
];

// ---------- core rule-based parser ----------

function ruleBasedParse(text: string, providerName: string): ParsedBrief {
  const source = text ?? "";
  const lower = source.toLowerCase();

  const detections: Detection[] = [];
  const assumptions: string[] = [];
  const warnings: string[] = [];
  const blocks: ParsedBlock[] = [];
  const exclusions: ParsedExclusion[] = [];
  const risks: ParsedRisk[] = [];
  const decisions: ParsedDecision[] = [];

  const detectedKeys = new Set<string>();
  const blockById = new Map<string, ParsedBlock>();

  // ----- 1. exclusion detection (negation-scoped) -----
  const excludedKeys = new Set<string>();
  for (const sentence of sentences(source)) {
    const sLower = sentence.toLowerCase();
    const negated = NEGATION_CUES.some((cue) => sLower.includes(cue));
    if (!negated) continue;
    for (const target of EXCLUSION_TARGETS) {
      if (excludedKeys.has(target.key)) continue;
      if (has(sLower, target.patterns)) {
        excludedKeys.add(target.key);
        exclusions.push({
          id: `exc_${target.key}`,
          key: target.key,
          label: target.label,
          snippet: sentence.replace(/\s+/g, " ").trim().slice(0, 160),
        });
        detections.push({
          id: `det_exc_${target.key}`,
          kind: "exclusion",
          key: target.key,
          label: target.label,
          confidence: 0.9,
          snippet: sentence.replace(/\s+/g, " ").trim().slice(0, 160),
          proposal: `Add "${target.label}" to hard exclusions`,
          status: "excluded",
        });
      }
    }
  }

  // ----- 2. keyword detection -----
  for (const def of KEYWORD_DEFS) {
    const hit = firstHit(lower, def.patterns);
    if (!hit) continue;
    detectedKeys.add(def.key);
    detections.push({
      id: `det_${def.key}`,
      kind: def.kind,
      key: def.key,
      label: def.label,
      confidence: def.confidence,
      snippet: snippetAround(source, hit.index, hit.length),
      proposal: proposalFor(def.key),
      status: "required",
    });
  }

  // ----- 3. special phrase detection -----
  const usbFirst = has(lower, ["usb-first", "usb first", "usb powered first", "usb only"]);
  const batteryOptional =
    has(lower, ["battery optional", "optional battery", "battery is optional", "battery (optional)", "battery deferred", "battery later", "battery second"]) ||
    (detectedKeys.has("battery") && !usbFirst && excludedKeys.has("battery_first"));
  const bleSetup = has(lower, ["ble setup", "ble provisioning", "bluetooth setup", "setup over ble", "ble onboarding", "ble pairing"]);

  // ----- helpers to add blocks -----
  const addBlock = (
    id: string,
    status: BlockStatus,
    priority: Priority,
    riskLevel: RiskLevel,
    detectionKey: string,
    extraNote?: string,
  ) => {
    const spec = BLOCK_SPECS[id];
    if (!spec) return;
    if (blockById.has(id)) {
      // upgrade status toward "required" and merge notes
      const existing = blockById.get(id)!;
      if (existing.status !== "required" && status === "required") existing.status = "required";
      if (extraNote && !existing.notes.includes(extraNote)) existing.notes = `${existing.notes} ${extraNote}`.trim();
      return;
    }
    const block: ParsedBlock = {
      id: spec.id,
      name: spec.name,
      category: spec.category,
      zone: spec.zone,
      status,
      priority,
      riskLevel,
      notes: extraNote ? `${spec.note} ${extraNote}`.trim() : spec.note,
      candidateComponents: [...spec.candidateComponents],
      detectionKey,
    };
    blockById.set(id, block);
    blocks.push(block);
  };

  // ----- 4. block derivation rules -----

  // Power
  const usbDetected = detectedKeys.has("usb") || detectedKeys.has("usb_c");
  if (usbFirst) {
    addBlock("usb_power", "required", "must", "low", "usb_c");
    addBlock("usb_protection", "required", "must", "low", "usb_c");
    addBlock("regulator", "required", "must", "medium", "regulator");
    assumptions.push("Detected “USB-first”, so USB-C input, input protection and the 3.3V regulator are marked required.");
  } else if (usbDetected) {
    addBlock("usb_power", "required", "must", "low", detectedKeys.has("usb_c") ? "usb_c" : "usb");
    if (detectedKeys.has("regulator") || detectedKeys.has("v3v3")) {
      addBlock("usb_protection", "required", "must", "low", "usb_c");
      addBlock("regulator", "required", "must", "medium", "regulator");
    }
  }
  if ((detectedKeys.has("regulator") || detectedKeys.has("v3v3")) && !blockById.has("regulator")) {
    addBlock("regulator", "required", "must", "medium", "regulator");
  }

  if (batteryOptional) {
    addBlock("battery_sense", "optional", "future", "low", "battery", "Optional battery-voltage sense only — no charger in Rev 0.1.");
    assumptions.push("Battery treated as optional/deferred: an optional battery-sense footprint is proposed, but no charger.");
  } else if (detectedKeys.has("battery") && !excludedKeys.has("battery_first")) {
    addBlock("battery_sense", "deferred", "future", "low", "battery");
    warnings.push("Battery is mentioned but its scope (optional vs required, charger vs sense-only) is unclear — defaulting to a deferred sense footprint.");
  }

  // MCU
  if (detectedKeys.has("esp32")) {
    addBlock("esp32", "required", "must", "high", "esp32");
    assumptions.push("Detected ESP32: proposing a pre-certified ESP32-class module as the MCU/radio.");
  }

  // Connectivity
  if (detectedKeys.has("wifi")) {
    addBlock("esp32", "required", "must", "high", "wifi", "Wi-Fi to cloud; test RSSI in real greenhouses.");
    addBlock("antenna_note", "optional", "should", "medium", "wifi");
    risks.push({
      id: "risk_antenna_keepout",
      title: "Antenna keepout in enclosure",
      severity: "medium",
      description: "Wi-Fi antenna performance suffers if copper, metal, cables or wet surfaces sit under/beside the antenna.",
      mitigation: "Respect the module antenna keepout; place the antenna at a board edge with a ground-plane cutout.",
    });
    assumptions.push("Detected Wi-Fi: added a Wi-Fi note and an antenna-keepout risk.");
  }
  if (bleSetup) {
    addBlock("esp32", "required", "must", "high", "ble", "Optional BLE setup/onboarding flow.");
    assumptions.push("Detected BLE setup: noted optional BLE onboarding on the MCU (no separate radio hardware).");
  }
  if (detectedKeys.has("gateway") && !excludedKeys.has("gateway")) {
    warnings.push("A gateway/hub is mentioned — confirm whether Rev 0.1 truly needs a separate gateway, or whether direct Wi-Fi is enough.");
  }

  // Sensors — temp/humidity
  const tempRh = detectedKeys.has("temp_rh") || detectedKeys.has("temperature") || detectedKeys.has("humidity") || detectedKeys.has("sht3x") || detectedKeys.has("sht4x") || detectedKeys.has("aht20") || detectedKeys.has("bme280");
  if (tempRh) {
    addBlock("temp_humidity", "required", "must", "high", "temp_rh");
    addBlock("i2c_pullups", "required", "must", "low", "i2c");
    assumptions.push("Detected temperature/humidity sensing: proposing an I2C temp/RH sensor with bus pull-ups.");
  }

  // Sensors — soil
  const soil = detectedKeys.has("soil_moisture") || detectedKeys.has("capacitive_probe") || detectedKeys.has("resistive_probe");
  if (soil) {
    addBlock("soil_connector", "required", "must", "medium", "soil_moisture");
    addBlock("soil_protection", "required", "must", "high", "soil_moisture");
    assumptions.push("Detected soil moisture: proposing a soil-probe connector plus an analog protection/filter stage before the ADC.");
    if (detectedKeys.has("capacitive_probe")) {
      addBlock("soil_connector", "required", "must", "medium", "capacitive_probe", "Candidate: capacitive probe (less corrosion than resistive).");
    }
  }

  // Sensors — light
  const light = detectedKeys.has("light") || detectedKeys.has("lux") || detectedKeys.has("bh1750") || detectedKeys.has("veml7700") || detectedKeys.has("par");
  if (light) {
    addBlock("light_sensor", "optional", "should", "medium", "light");
    assumptions.push("Detected light sensing: proposing an optional I2C ambient-light sensor (context, not PAR).");
  }

  // Interfaces
  if (detectedKeys.has("i2c")) addBlock("i2c_pullups", "required", "must", "low", "i2c");
  if (detectedKeys.has("debug_header") || detectedKeys.has("programming_header")) addBlock("debug_header", "required", "must", "low", "debug_header");
  if (detectedKeys.has("test_point")) addBlock("test_points", "required", "must", "low", "test_point");

  // User interaction
  if (detectedKeys.has("led")) addBlock("status_led", "required", "should", "low", "led");
  if (detectedKeys.has("button") || detectedKeys.has("pairing")) addBlock("button", "required", "should", "low", "button");

  // ----- 5. scope-creep warnings for advanced sensors -----
  const advanced: { key: string; label: string }[] = [
    { key: "ph", label: "pH" },
    { key: "ec", label: "EC" },
    { key: "co2", label: "CO₂" },
    { key: "camera", label: "Camera" },
  ];
  for (const a of advanced) {
    if (detectedKeys.has(a.key)) {
      if (excludedKeys.has(a.key)) {
        // handled as an exclusion already
      } else {
        warnings.push(`${a.label} is mentioned without exclusion language. This may be scope creep for the Bloomii MVP — consider excluding or deferring it.`);
      }
    }
  }

  // Automation
  const automationDetected = has(lower, ["automation", "actuator", "actuators"]) || detectedKeys.has("valve") || detectedKeys.has("fan") || detectedKeys.has("relay");
  const automationKeywords = has(lower, ["automation", "actuator", "valve", "fan", "relay", "grow light"]);
  if (automationDetected || automationKeywords) {
    if (!excludedKeys.has("automation")) {
      warnings.push("Automation / actuators (valves, fans, relays, grow lights) detected. For the Bloomii MVP this is best excluded or deferred — it adds mains-voltage, safety and certification complexity.");
      decisions.push({
        id: "dec_automation",
        title: "Automation / actuators",
        category: "Scope",
        currentRecommendation: "Exclude from Rev 0.1 (monitoring-only)",
        status: "avoid_for_now",
        whyItMatters: "Actuation adds mains voltage, safety, certification and firmware complexity that can stall the first PCB.",
        riskLevel: "high",
        smallestTest: "Validate the monitoring value loop first; prototype any actuation on a separate board.",
      });
    }
  }

  // ----- 6. environmental risks -----
  for (const spec of ENV_RISKS) {
    if (spec.triggers.some((t) => detectedKeys.has(t))) {
      if (!risks.some((r) => r.title === spec.title)) {
        risks.push({ id: `risk_env_${spec.title.replace(/[^a-z]+/gi, "_").toLowerCase()}`, title: spec.title, severity: spec.severity, description: spec.description, mitigation: spec.mitigation });
      }
    }
  }

  // ----- 7. decisions derived from power/connectivity/soil -----
  decisions.unshift(...derivedDecisions({ usbFirst, usbDetected, batteryOptional, detectedKeys, soil }));

  // ----- 8. exclusions -> decisions & assumptions -----
  if (exclusions.length > 0) {
    assumptions.push(`Treated ${exclusions.length} item(s) as out-of-scope per exclusion language: ${exclusions.map((e) => e.label).join(", ")}.`);
  }

  // ----- 9. missing recommended blocks -----
  const ids = new Set(blocks.map((b) => b.id));
  const recoKeys = new Set<string>();
  if (usbDetected || usbFirst) recoKeys.add("usb_present");
  if (soil) recoKeys.add("soil_present");
  if (tempRh) recoKeys.add("temp_humidity_present");
  if (light) recoKeys.add("light_present");
  if (detectedKeys.has("i2c") || tempRh) recoKeys.add("i2c");
  if (detectedKeys.has("wifi")) recoKeys.add("wifi");
  if (detectedKeys.has("esp32")) recoKeys.add("esp32");
  if (detectedKeys.has("antenna")) recoKeys.add("antenna");
  const missingRecommended = RECOMMENDED.filter((r) => (r.onlyIf ? r.onlyIf(recoKeys) : true) && !r.satisfied(ids, recoKeys)).map((r) => r.label);

  // ----- 10. ambiguities -----
  const ambiguities: string[] = [];
  if (detectedKeys.has("battery") && !batteryOptional && !excludedKeys.has("battery_first")) ambiguities.push("Battery scope unclear (optional vs required, charger vs sense-only).");
  if (detectedKeys.has("light") && has(lower, ["grow light"])) ambiguities.push("“Light” is ambiguous: ambient-light sensing vs a grow light (grow lights are out of scope).");
  if (detectedKeys.has("wifi") && detectedKeys.has("gateway")) ambiguities.push("Both Wi-Fi and a gateway are mentioned — the connectivity topology is ambiguous.");
  if (detectedKeys.has("resistive_probe") && detectedKeys.has("capacitive_probe")) ambiguities.push("Both resistive and capacitive soil probes are mentioned — pick one for Rev 0.1.");
  if (blocks.length === 0 && exclusions.length === 0) ambiguities.push("No recognisable hardware keywords were found — the brief may be too vague to parse.");
  for (const d of detections) {
    if (d.kind !== "exclusion" && d.confidence <= 0.55) ambiguities.push(`Low-confidence detection: “${d.label}”.`);
  }

  // ----- 11. summary -----
  const summary: ParsedSummary = {
    requiredBlocks: blocks.filter((b) => b.status === "required").map((b) => b.name),
    optionalDeferred: blocks.filter((b) => b.status === "optional" || b.status === "deferred").map((b) => `${b.name} (${b.status})`),
    exclusions: exclusions.map((e) => e.label),
    risks: risks.map((r) => r.title),
    missingRecommended,
    ambiguities: dedupe(ambiguities),
  };

  return {
    sourceText: source,
    providerName,
    detections,
    assumptions: dedupe(assumptions),
    warnings: dedupe(warnings),
    blocks,
    exclusions,
    risks,
    decisions,
    summary,
  };
}

// ---------- rule sub-helpers ----------

function proposalFor(key: string): string {
  const spec = BLOCK_SPECS[key];
  if (spec) return `Propose block: ${spec.name}`;
  const map: Record<string, string> = {
    usb_c: "Propose USB-C power input (required if USB-first)",
    usb: "Propose USB power input",
    wifi: "Wi-Fi note on MCU + antenna keepout risk",
    ble: "Optional BLE setup note on MCU",
    bluetooth: "Bluetooth note on MCU",
    temp_rh: "Propose temp/RH sensor block",
    temperature: "Propose temp/RH sensor block",
    humidity: "Propose temp/RH sensor block",
    soil_moisture: "Propose soil connector + analog protection",
    capacitive_probe: "Candidate: capacitive soil probe",
    light: "Propose optional light sensor",
    i2c: "Propose I2C pull-ups",
    debug_header: "Propose programming/debug header",
    test_point: "Propose test-point bank",
    antenna: "Antenna keepout note",
    ph: "Flag pH as possible scope creep",
    ec: "Flag EC as possible scope creep",
    co2: "Flag CO₂ as possible scope creep",
    camera: "Flag camera as possible scope creep",
    automation: "Suggest excluding/deferring automation",
    greenhouse: "Add greenhouse environmental risks",
  };
  return map[key] ?? "Record detection for review";
}

interface DecisionCtx {
  usbFirst: boolean;
  usbDetected: boolean;
  batteryOptional: boolean;
  detectedKeys: Set<string>;
  soil: boolean;
}

function derivedDecisions(ctx: DecisionCtx): ParsedDecision[] {
  const out: ParsedDecision[] = [];
  if (ctx.usbFirst || ctx.usbDetected || ctx.detectedKeys.has("battery")) {
    out.push({
      id: "dec_power_model",
      title: "Power model for Rev 0.1",
      category: "Power",
      currentRecommendation: ctx.usbFirst ? "USB-first" : "USB-first (battery later)",
      status: "recommended_now",
      whyItMatters: "USB-first gives the fastest reliable telemetry without battery/charger debugging.",
      riskLevel: "medium",
      smallestTest: "Confirm greenhouse power access with pilot candidates; run any battery work on a separate board.",
    });
  }
  if (ctx.batteryOptional || ctx.detectedKeys.has("battery")) {
    out.push({
      id: "dec_battery_charger",
      title: "Battery charger inclusion",
      category: "Power",
      currentRecommendation: "Defer",
      status: "defer",
      whyItMatters: "A charger adds safety, certification and firmware complexity that can stall Rev 0.1.",
      riskLevel: "medium",
      smallestTest: "Build a separate battery feasibility board.",
    });
  }
  if (ctx.detectedKeys.has("wifi")) {
    out.push({
      id: "dec_connectivity",
      title: "Connectivity model",
      category: "Connectivity",
      currentRecommendation: "Wi-Fi first, optional BLE setup",
      status: "recommended_now",
      whyItMatters: "Direct-to-cloud Wi-Fi avoids a gateway and is familiar to users, but greenhouse signal is a real risk.",
      riskLevel: "high",
      smallestTest: "RSSI tests in 3–5 real greenhouses.",
    });
  }
  if (ctx.soil) {
    out.push({
      id: "dec_soil_probe",
      title: "Soil moisture probe",
      category: "Sensing",
      currentRecommendation: "One wired capacitive probe with analog protection",
      status: "recommended_now",
      whyItMatters: "A soil probe differentiates Bloomii while keeping the electronics simple.",
      riskLevel: "high",
      smallestTest: "Dry/wet/category testing across several soil types.",
    });
  }
  return out;
}

function dedupe(items: string[]): string[] {
  return Array.from(new Set(items));
}

// ---------- providers ----------

export const RuleBasedBriefParserProvider: BriefParserProvider = {
  name: "Rule-based (local)",
  parse(text: string): ParsedBrief {
    return ruleBasedParse(text, this.name);
  },
};

/**
 * Mock LLM provider — no API. It reuses the deterministic parser and adds a
 * transparency note so the UI can demonstrate the pluggable provider
 * architecture. A real LLM provider would replace/augment `parse` here.
 */
export const MockLLMBriefParserProvider: BriefParserProvider = {
  name: "Mock LLM (local, no API)",
  parse(text: string): ParsedBrief {
    const parsed = ruleBasedParse(text, this.name);
    return {
      ...parsed,
      assumptions: [
        ...parsed.assumptions,
        "Mock LLM mode: results are produced by the local rule-based parser. A real LLM provider could refine phrasing and infer implicit requirements, but is not required for v1.",
      ],
    };
  },
};

export const BRIEF_PARSER_PROVIDERS: BriefParserProvider[] = [RuleBasedBriefParserProvider, MockLLMBriefParserProvider];

/** Convenience: parse with a provider (defaults to rule-based). */
export function parseBrief(text: string, provider: BriefParserProvider = RuleBasedBriefParserProvider): ParsedBrief {
  return provider.parse(text);
}

/** Serialize a parsed brief for the "Copy as JSON" action. */
export function parsedBriefToJson(parsed: ParsedBrief): string {
  return JSON.stringify(parsed, null, 2);
}
