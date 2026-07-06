import type { Project, ValidationResult } from "@/types/schema";
import type {
  CopilotActionCard,
  CopilotInput,
  CopilotProvider,
  CopilotResponse,
} from "./copilotTypes";
import {
  COPILOT_DISCLAIMER,
  activeBlocks,
  blockText,
  bullets,
  findBlock,
  hasBlock,
  makeAction,
  makeCard,
  mentions,
  numbered,
} from "./templates";
import { generateBattery, generateLightSensor, generateScopeCreep, generateSimplify } from "./scopeAdvisor";
import { generateTopRisks } from "./riskAdvisor";
import { generateExpertPrompt } from "./reviewPromptGenerator";
import { generatePcbPrompt } from "./pcbPromptGenerator";
import {
  generateDecisionsBlocking,
  generateDecisionsDefer,
  generateDecisionsExpert,
  generateDecisionsSmallestTests,
  generateDecisionsTest,
} from "./decisionAdvisor";
import {
  generateComponentsBlocking,
  generateComponentsExactParts,
  generateComponentsExpertQuestions,
  generateComponentsPrototypeRisk,
  generateComponentsVague,
} from "./componentAdvisor";
import {
  generatePcbBadSensor,
  generatePcbCritical,
  generatePcbDesignerFirst,
  generatePcbOpen,
  generatePcbWifiFail,
} from "./pcbAdvisor";
import {
  generateFwBringup,
  generateFwLibraries,
  generateFwPinRisks,
  generateFwReady,
  generateFwTelemetryMissing,
  generateFwVerify,
} from "./firmwareAdvisor";
import {
  generateTcAlertFields,
  generateTcComplete,
  generateTcFutureFields,
  generateTcMissingFields,
  generateTcStale,
  generateTcStoreFirst,
} from "./telemetryAdvisor";
import {
  generateTpBeforePcb,
  generateTpBlockPilot,
  generateTpRiskCoverage,
  generateTpSmallest,
  generateTpStopManufacturing,
} from "./testPlanAdvisor";
import {
  generatePpFixBeforeMoney,
  generatePpIncomplete,
  generatePpReady5Board,
  generatePpReadyPilot,
  generatePpStopGates,
  generatePpSupportProblems,
} from "./pilotAdvisor";

const REVIEW_DISCLAIMER = `---\n_${COPILOT_DISCLAIMER}_`;

// ---------- test-point knowledge ----------

const TP_TARGETS = [
  { key: "5v", label: "TP_5V", signal: "5V rail", re: /5\s*v|vbus/i, loc: "usb_protection" },
  { key: "3v3", label: "TP_3V3", signal: "3.3V rail", re: /3\.?3|3v3/i, loc: "regulator" },
  { key: "gnd", label: "TP_GND", signal: "GND", re: /gnd|ground/i, loc: "regulator" },
  { key: "soil", label: "TP_ADC_SOIL", signal: "Soil analog (filtered)", re: /soil|adc/i, loc: "soil_protection" },
  { key: "sda", label: "TP_SDA", signal: "I2C SDA", re: /sda/i, loc: "esp32" },
  { key: "scl", label: "TP_SCL", signal: "I2C SCL", re: /scl/i, loc: "esp32" },
  { key: "tx", label: "TP_TX", signal: "UART TX", re: /tx/i, loc: "debug_header" },
  { key: "rx", label: "TP_RX", signal: "UART RX", re: /rx/i, loc: "debug_header" },
];

function missingTestPoints(project: Project) {
  return TP_TARGETS.filter((t) => !project.testPoints.some((tp) => t.re.test(`${tp.label} ${tp.signal}`)));
}

// ---------- validation → action cards ----------

function noteCard(project: Project, blockId: string, title: string, note: string, severity: CopilotActionCard["severity"] = "warning"): CopilotActionCard | null {
  const b = findBlock(project, blockId);
  if (!b) return null;
  return makeCard({
    title,
    description: note,
    severity,
    actionType: "add_note",
    relatedBlockIds: [blockId],
    action: makeAction({ actionType: "add_note", blockId, note }),
  });
}

function validationToCards(project: Project, validation: ValidationResult[]): CopilotActionCard[] {
  const cards: CopilotActionCard[] = [];
  const ids = new Set(validation.map((v) => v.id));

  if (ids.has("usb_cc")) {
    const c = noteCard(project, "usb_power", "Add USB-C CC resistor note", "Add 5.1k CC pull-down resistors so the device is detected as a UFP/sink.");
    if (c) cards.push(c);
  }
  if (ids.has("antenna_keepout")) {
    const c = noteCard(project, "esp32", "Add antenna keepout note", "Antenna keepout: no copper/metal/cables/wet surfaces under or beside the antenna; follow the module datasheet.");
    if (c) cards.push(c);
  }
  if (ids.has("temp_airflow") || ids.has("temp_zone")) {
    const c = noteCard(project, "temp_humidity", "Add temp/RH airflow warning", "Needs airflow + splash protection; keep away from regulator/MCU heat; protect from condensation.");
    if (c) cards.push(c);
  }
  if (ids.has("reg_peak")) {
    const c = noteCard(project, "regulator", "Add ESP32 peak-current note to regulator", "Size the regulator for ~500 mA Wi-Fi bursts with bulk + decoupling caps.");
    if (c) cards.push(c);
  }
  if (ids.has("light_optical")) {
    const c = noteCard(project, "light_sensor", "Add optical-exposure note to light sensor", "Needs an enclosure window/optical path; treat as context only (no PAR/PPFD).", "suggestion");
    if (c) cards.push(c);
  }
  if (ids.has("soil_direct")) {
    cards.push(
      makeCard({
        title: "Add a soil analog protection/filter block",
        description: "The soil probe must pass through a series R + RC low-pass + ESD clamp BEFORE the ADC. This is an electrical design change — add the block on the canvas and have an expert size it (not auto-applied).",
        severity: "critical",
        actionType: "none",
        relatedBlockIds: [],
      }),
    );
  }
  if (ids.has("i2c_pullups")) {
    cards.push(
      makeCard({
        title: "Add I2C pull-ups",
        description: "Add 4.7k pull-ups to 3V3 on SDA/SCL. Add the passives block on the canvas (not auto-applied).",
        severity: "warning",
        actionType: "none",
        relatedBlockIds: [],
      }),
    );
  }
  for (const t of missingTestPoints(project)) {
    cards.push(
      makeCard({
        title: `Add missing test point: ${t.label}`,
        description: `${t.signal} — for bring-up and debugging.`,
        severity: "suggestion",
        actionType: "add_test_point",
        relatedBlockIds: hasBlock(project, t.loc) ? [t.loc] : [],
        action: makeAction({
          actionType: "add_test_point",
          testPoint: { label: t.label, signal: t.signal, reason: "Bring-up / debugging.", locationBlockId: hasBlock(project, t.loc) ? t.loc : undefined },
        }),
      }),
    );
  }
  return cards;
}

/** Gather the standing Copilot findings (critique + scope) for the review pack. */
export function gatherCopilotFindings(project: Project, validation: ValidationResult[]): CopilotActionCard[] {
  return [...validationToCards(project, validation), ...generateScopeCreep(project).actions];
}

// ---------- generators ----------

function check(label: string, ok: boolean): string {
  return `- ${ok ? "✅" : "❌"} ${label}`;
}

function generateCritique(project: Project, validation: ValidationResult[]): CopilotResponse {
  const usbFirst = hasBlock(project, "usb_power");
  const esp = hasBlock(project, "esp32");
  const has3v3 = project.powerRails.some((r) => /3\.?3/.test(r.voltage)) || project.nets.some((n) => n.signalClass === "power" && /3\.?3/.test(n.voltage ?? ""));
  const i2cSensors = activeBlocks(project).filter((b) => b.category === "sensor" && b.ports.some((p) => p.electricalType === "i2c"));
  const sensorsWired = i2cSensors.length > 0 && project.nets.some((n) => n.signalClass === "i2c");
  const soilProtected = hasBlock(project, "soil_protection") && !validation.some((v) => v.id === "soil_direct");
  const debugOk = hasBlock(project, "debug_header") && project.testPoints.length >= 6;
  const scope = generateScopeCreep(project);
  const scopeClean = scope.actions.length === 0;
  const battery = findBlock(project, "battery_sense");
  const batteryOk = !battery || battery.status !== "required";
  const risksDocumented = project.risks.some((r) => /humid|condensation|wi-?fi|sun|temperature/i.test(`${r.title} ${r.description}`));
  const blocking = validation.filter((v) => v.severity === "critical" || v.severity === "error").length;
  const reviewReady = blocking === 0;

  const content = [
    "## Architecture critique",
    "",
    check("USB-first architecture (no battery-first)", usbFirst && batteryOk),
    check("ESP32-class module present", esp),
    check("3.3V logic rail present", has3v3),
    check("Sensors connected over I2C sensibly", sensorsWired),
    check("Soil probe protected (not straight to ADC)", soilProtected),
    check("Debug header + ≥6 test points", debugOk),
    check("No excluded features creeping in", scopeClean),
    check("Battery kept optional/deferred", batteryOk),
    check("Greenhouse-specific risks documented", risksDocumented),
    check("Ready for expert review (0 critical/error)", reviewReady),
    "",
    blocking > 0
      ? `> **${blocking} blocking finding(s)** remain. See the action cards below and the Validation panel.`
      : "> No blocking findings — still get a human expert to review before any PCB.",
    "",
    "**Overall:** " +
      (reviewReady && scopeClean
        ? "Lean and on-scope. Tighten notes/test points, then send to an expert."
        : "Solid core, but resolve the items above before expert review."),
    "",
    REVIEW_DISCLAIMER,
  ].join("\n");

  return { intent: "critique", content, relatedBlockIds: [], relatedNetIds: [], actions: validationToCards(project, validation) };
}

function generateMissingTestPoints(project: Project): CopilotResponse {
  const missing = missingTestPoints(project);
  const actions = missing.map((t) =>
    makeCard({
      title: `Add ${t.label}`,
      description: `${t.signal} — for bring-up and debugging.`,
      severity: "suggestion",
      actionType: "add_test_point",
      relatedBlockIds: hasBlock(project, t.loc) ? [t.loc] : [],
      action: makeAction({ actionType: "add_test_point", testPoint: { label: t.label, signal: t.signal, reason: "Bring-up / debugging.", locationBlockId: hasBlock(project, t.loc) ? t.loc : undefined } }),
    }),
  );
  const content = [
    "## Missing test points",
    "",
    missing.length === 0
      ? "All the key rails/signals have a test point (5V, 3.3V, GND, soil ADC, SDA, SCL, TX, RX). Nice."
      : `Missing test points for: **${missing.map((m) => m.label).join(", ")}**. Add pads so pilot bring-up and field debugging are practical.`,
    "",
    REVIEW_DISCLAIMER,
  ].join("\n");
  return { intent: "missing_test_points", content, relatedBlockIds: [], relatedNetIds: [], actions };
}

function generateRevChecklist(): CopilotResponse {
  const cat = (title: string, items: string[]) => `### ${title}\n${items.map((i) => `- [ ] ${i}`).join("\n")}`;
  const content = [
    "## Rev 0.1 checklist",
    "",
    cat("Architecture", ["Core loop intact (measure → alert → act)", "No excluded features in required scope", "One board, one revision"]),
    "",
    cat("Power", ["USB-C + CC resistors", "Input protection (TVS/fuse/reverse)", "3.3V regulator sized for Wi-Fi peaks", "Bulk + decoupling caps"]),
    "",
    cat("MCU / connectivity", ["Pre-certified ESP32 module", "Antenna keepout documented", "EN/IO0 straps correct", "Wi-Fi reconnect + RSSI logging in firmware"]),
    "",
    cat("Sensors", ["I2C temp/RH with pull-ups", "Airflow + splash protection", "Light sensor optional + windowed (or deferred)"]),
    "",
    cat("Soil probe", ["Waterproof connector + strain relief", "Analog protection/filter before ADC", "ADC1 pin only", "Category-based output copy"]),
    "",
    cat("Debug / test", ["UART/EN/IO0 header", "Test points for 5V/3V3/GND/soil/SDA/SCL/TX/RX"]),
    "",
    cat("Enclosure", ["IP54+ target", "Sensor exposure zone", "UV/heat tolerance", "Cable entry strain relief"]),
    "",
    cat("Firmware", ["Telemetry + heartbeat", "Offline/stale handling", "Sensor read failure handling", "OTA/flash path via header"]),
    "",
    cat("Expert review", ["0 critical/error findings", "Review pack + prompts prepared", "Reviewer feedback captured"]),
    "",
    cat("Manufacture readiness", ["BOM candidates + alternatives", "Risky/expensive parts flagged", "5–10 board pilot plan"]),
    "",
    REVIEW_DISCLAIMER,
  ].join("\n");
  return { intent: "rev_checklist", content, relatedBlockIds: [], relatedNetIds: [], actions: [] };
}

function generateSoilReview(project: Project): CopilotResponse {
  const conn = findBlock(project, "soil_connector");
  const prot = findBlock(project, "soil_protection");
  const soilPin = project.pinMap.find((p) => /soil/i.test(`${p.function} ${p.connectedToBlockId ?? ""}`) || p.connectedToBlockId === "soil_protection");
  const items = [
    check("External wired connector present", !!conn && conn.status !== "excluded"),
    check("Power / signal / GND on connector", !!conn && conn.ports.some((p) => p.electricalType === "power") && conn.ports.some((p) => p.electricalType === "analog") && conn.ports.some((p) => p.electricalType === "ground")),
    check("Analog protection/filter block before ADC", !!prot && prot.status !== "excluded"),
    check("Soil ADC on an ADC1-capable pin", !!soilPin && /adc1|gpio\s*3[2-9]|gpio\s*36|gpio\s*39/i.test(`${soilPin.mcuPin} ${soilPin.constraints ?? ""}`)),
    check("Optional switched probe power considered", hasBlock(project, "probe_power_switch")),
    check("Detection of missing/shorted probe (firmware)", !!conn?.ports.some((p) => p.id === "DETECT")),
  ];
  const content = [
    "## Soil probe architecture review",
    "",
    items.join("\n"),
    "",
    "**Guidance:**",
    bullets([
      "Present readings as **categories** (wet / good / drying / dry), not precise moisture %.",
      "Add app copy: *soil moisture is measured near the probe; other pots may differ.*",
      "Power the probe only during measurement to cut corrosion/drift (optional switch).",
      "Never wire the probe straight to the ADC — always through the protection/filter.",
    ]),
    "",
    REVIEW_DISCLAIMER,
  ].join("\n");
  return { intent: "soil_review", content, relatedBlockIds: [conn?.id, prot?.id].filter(Boolean) as string[], relatedNetIds: [], actions: [] };
}

function generatePinmapReview(project: Project): CopilotResponse {
  const soilPin = project.pinMap.find((p) => /soil/i.test(`${p.function} ${p.connectedToBlockId ?? ""}`) || p.connectedToBlockId === "soil_protection");
  const adc2 = [0, 2, 4, 12, 13, 14, 15, 25, 26, 27];
  const soilAdc2 = !!soilPin && /gpio\s*(\d+)/i.test(soilPin.mcuPin) && adc2.includes(Number(soilPin.mcuPin.match(/gpio\s*(\d+)/i)?.[1]));
  const items = [
    check("Soil ADC on ADC1 (GPIO32–39)", !!soilPin && !soilAdc2),
    check("ADC2 avoided for soil while Wi-Fi active", !soilAdc2),
    check("I2C SDA/SCL assigned", project.pinMap.some((p) => /sda/i.test(p.function)) && project.pinMap.some((p) => /scl/i.test(p.function))),
    check("UART TX/RX exposed", project.pinMap.some((p) => /tx/i.test(p.function)) && project.pinMap.some((p) => /rx/i.test(p.function))),
    check("EN + BOOT/IO0 exposed", project.pinMap.some((p) => /\ben\b|reset/i.test(p.function)) && project.pinMap.some((p) => /boot|io0/i.test(p.function))),
    check("LED + button on safe GPIOs", project.pinMap.some((p) => /led/i.test(p.function)) && project.pinMap.some((p) => /btn|button/i.test(p.function))),
  ];
  const content = [
    "## ESP32 pin-map review",
    "",
    items.join("\n"),
    "",
    soilAdc2
      ? "> ⚠️ The soil ADC looks like an **ADC2** pin — unusable while Wi-Fi is active. Move it to an ADC1 pin (GPIO32–39)."
      : "> Soil ADC on ADC1 — good.",
    "",
    "**Also check:** strapping pins (GPIO0/2/12/15) only used if you understand boot behaviour; keep test points on key signals.",
    "",
    REVIEW_DISCLAIMER,
  ].join("\n");
  return { intent: "pinmap_review", content, relatedBlockIds: ["esp32"], relatedNetIds: [], actions: [] };
}

function generateGreenhouseReliability(project: Project): CopilotResponse {
  const cards: CopilotActionCard[] = [];
  const temp = findBlock(project, "temp_humidity");
  if (temp && !/airflow|splash|vent/i.test(blockText(temp))) {
    cards.push(
      makeCard({
        title: "Add temp/RH airflow + splash note",
        description: "Document airflow, splash and condensation protection.",
        severity: "suggestion",
        actionType: "add_note",
        relatedBlockIds: [temp.id],
        action: makeAction({ actionType: "add_note", blockId: temp.id, note: "Ensure airflow; splash + condensation protection; keep away from heat." }),
      }),
    );
  }
  const content = [
    "## Greenhouse reliability review",
    "",
    "Work through this checklist — it's where greenhouse products usually fail:",
    "",
    bullets([
      "Sensor **airflow** (reads greenhouse air, not trapped enclosure air).",
      "**Splash / condensation** protection on sensors and openings.",
      "**Antenna placement** clear of metal/cables/wet surfaces.",
      "**Connector corrosion** resistance + **cable strain relief** at the probe.",
      "**UV / heat** exposure of the enclosure material.",
      "Enclosure **does not trap heat** near the temp/RH sensor.",
      "**Soil probe cable** robustness for repeated wet handling.",
      "**LED visibility** without being visual noise at night.",
      "**Button** accessible but protected from accidental/again-and-again presses.",
    ]),
    "",
    REVIEW_DISCLAIMER,
  ].join("\n");
  return { intent: "greenhouse_reliability", content, relatedBlockIds: temp ? [temp.id] : [], relatedNetIds: [], actions: cards };
}

function generateSprintTasks(project: Project, validation: ValidationResult[]): CopilotResponse {
  const tasks: string[] = [];
  validation.filter((v) => v.severity === "critical" || v.severity === "error").forEach((v) => tasks.push(`Fix (${v.severity}): ${v.title} — ${v.recommendation}`));
  missingTestPoints(project).forEach((t) => tasks.push(`Add test point ${t.label} (${t.signal}).`));
  if (mentions(project, "camera") || mentions(project, "relay") || mentions(project, "mains")) tasks.push("Remove/deferred any excluded features creeping into scope.");
  tasks.push("Bench-prototype sensors on a dev board and log a greenhouse run.");
  tasks.push("Prepare the expert-review pack + PCB designer prompt and book a review.");
  tasks.push("Confirm regulator sizing for ESP32 Wi-Fi peaks.");
  tasks.push("Decide light sensor + battery scope for Rev 0.1.");

  const content = ["## Next sprint tasks", "", numbered(tasks), "", REVIEW_DISCLAIMER].join("\n");
  return {
    intent: "sprint_tasks",
    content,
    relatedBlockIds: [],
    relatedNetIds: [],
    actions: [
      makeCard({
        title: "Add expert-review question",
        description: "What should we remove or simplify before a PCB?",
        severity: "suggestion",
        actionType: "add_review_question",
        relatedBlockIds: [],
        action: makeAction({ actionType: "add_review_question", question: "What should we remove or simplify before committing to a PCB?" }),
      }),
    ],
  };
}

function generateReadiness(project: Project, validation: ValidationResult[]): CopilotResponse {
  const blocking = validation.filter((v) => v.severity === "critical" || v.severity === "error").length;
  const hasBom = project.bom.length > 0;
  const hasPins = project.pinMap.length > 0;
  const enoughTp = missingTestPoints(project).length === 0;
  const scopeClean = generateScopeCreep(project).actions.length === 0;
  const nets = project.nets.length > 0;

  const content = [
    "## Expert-review & exporter readiness",
    "",
    check("0 critical/error validation findings", blocking === 0),
    check("BOM candidates present", hasBom),
    check("Pin map present", hasPins),
    check("All key test points present", enoughTp),
    check("Scope is clean (no excluded features)", scopeClean),
    check("Nets/connections defined", nets),
    "",
    "### KiCad / SKiDL exporter readiness",
    bullets([
      "The design is netlist-shaped (blocks → symbols, ports → pins, nets → connections), so a SKiDL/KiCad exporter is feasible later.",
      "Before that's useful: map each candidate part to a real symbol + footprint, and confirm pin numbers.",
      "Do **not** treat any generated `.kicad_sch`/SKiDL as manufacturable — it needs ERC + expert review in KiCad.",
    ]),
    "",
    blocking === 0 && scopeClean ? "**Verdict:** ready to send to an electronics engineer for review." : "**Verdict:** resolve the unchecked items above before expert review.",
    "",
    REVIEW_DISCLAIMER,
  ].join("\n");
  return { intent: "readiness", content, relatedBlockIds: [], relatedNetIds: [], actions: [] };
}

// ---------- providers ----------

function route(input: CopilotInput): CopilotResponse {
  const { project, validation, intent } = input;
  switch (intent) {
    case "critique":
      return generateCritique(project, validation);
    case "missing_test_points":
      return generateMissingTestPoints(project);
    case "scope_creep":
      return generateScopeCreep(project);
    case "expert_prompt":
      return generateExpertPrompt(project, validation);
    case "pcb_prompt":
      return generatePcbPrompt(project);
    case "rev_checklist":
      return generateRevChecklist();
    case "top_risks":
      return generateTopRisks(project, validation, 5);
    case "simplify":
      return generateSimplify(project);
    case "battery":
      return generateBattery(project);
    case "light_sensor":
      return generateLightSensor(project);
    case "soil_review":
      return generateSoilReview(project);
    case "pinmap_review":
      return generatePinmapReview(project);
    case "greenhouse_reliability":
      return generateGreenhouseReliability(project);
    case "sprint_tasks":
      return generateSprintTasks(project, validation);
    case "readiness":
      return generateReadiness(project, validation);
    case "decisions_blocking":
      return generateDecisionsBlocking(project);
    case "decisions_defer":
      return generateDecisionsDefer(project);
    case "decisions_test":
      return generateDecisionsTest(project);
    case "decisions_smallest_tests":
      return generateDecisionsSmallestTests(project);
    case "decisions_expert":
      return generateDecisionsExpert(project);
    case "components_blocking":
      return generateComponentsBlocking(project, input.componentLibrary, input.componentMappings);
    case "components_vague":
      return generateComponentsVague(project, input.componentLibrary, input.componentMappings);
    case "components_prototype_risk":
      return generateComponentsPrototypeRisk(project, input.componentLibrary, input.componentMappings);
    case "components_exact_parts":
      return generateComponentsExactParts(project, input.componentLibrary, input.componentMappings);
    case "components_expert_questions":
      return generateComponentsExpertQuestions(project, input.componentLibrary, input.componentMappings);
    case "pcb_critical":
      return generatePcbCritical(project, input.pcbConstraints);
    case "pcb_designer_first":
      return generatePcbDesignerFirst(project, input.pcbConstraints);
    case "pcb_bad_sensor":
      return generatePcbBadSensor(project, input.pcbConstraints);
    case "pcb_wifi_fail":
      return generatePcbWifiFail(project, input.pcbConstraints);
    case "pcb_open":
      return generatePcbOpen(project, input.pcbConstraints);
    case "fw_ready":
      return generateFwReady(project, input.firmwareConfig);
    case "fw_pin_risks":
      return generateFwPinRisks(project, input.firmwareConfig);
    case "fw_verify":
      return generateFwVerify(project, input.firmwareConfig);
    case "fw_libraries":
      return generateFwLibraries(project, input.firmwareConfig);
    case "fw_telemetry_missing":
      return generateFwTelemetryMissing(project, input.firmwareConfig);
    case "fw_bringup":
      return generateFwBringup(project, input.firmwareConfig);
    case "tc_complete":
      return generateTcComplete(project, input.telemetryContract);
    case "tc_missing_fields":
      return generateTcMissingFields(project, input.telemetryContract);
    case "tc_store_first":
      return generateTcStoreFirst(project, input.telemetryContract);
    case "tc_alert_fields":
      return generateTcAlertFields(project, input.telemetryContract);
    case "tc_future_fields":
      return generateTcFutureFields(project, input.telemetryContract);
    case "tc_stale":
      return generateTcStale(project, input.telemetryContract);
    case "tp_before_pcb":
      return generateTpBeforePcb(project, input.testPlan);
    case "tp_block_pilot":
      return generateTpBlockPilot(project, input.testPlan);
    case "tp_risk_coverage":
      return generateTpRiskCoverage(project, input.testPlan);
    case "tp_smallest":
      return generateTpSmallest(project, input.testPlan);
    case "tp_stop_manufacturing":
      return generateTpStopManufacturing(project, input.testPlan);
    case "pp_ready_5board":
      return generatePpReady5Board(input);
    case "pp_ready_pilot":
      return generatePpReadyPilot(input);
    case "pp_stop_gates":
      return generatePpStopGates(input);
    case "pp_incomplete":
      return generatePpIncomplete(input);
    case "pp_fix_before_money":
      return generatePpFixBeforeMoney(input);
    case "pp_support_problems":
      return generatePpSupportProblems(input);
  }
}

/** Deterministic, offline provider (v1 default). */
export const ruleBasedCopilotProvider: CopilotProvider = {
  name: "rule-based",
  async generateResponse(input) {
    return route(input);
  },
};

/**
 * Mock LLM provider for future testing. It reuses the deterministic engine but
 * tags its output, so UI/tests can exercise an async provider seam.
 * TODO: replace with a real external provider (no API key required in v1).
 */
export const mockLlmCopilotProvider: CopilotProvider = {
  name: "mock-llm",
  async generateResponse(input) {
    const base = route(input);
    return { ...base, content: `> _(mock LLM — deterministic stand-in)_\n\n${base.content}` };
  },
};
