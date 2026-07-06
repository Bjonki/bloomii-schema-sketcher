import { ADC2_PINS } from "@/lib/firmware";
import {
  getBlocksWithoutRequirements,
  getCriticalFmeaWithoutMitigation,
  getExcludedFeatureViolations,
  getRequirementsWithoutTests,
  getTelemetryFieldsWithoutHardwareSource,
  getTestsWithoutRequirements,
} from "@/lib/graph";
import type { Block } from "@/types/schema";
import { STAGE_TIMELINE, type RuleContext, type RuleSeverity } from "./ruleTypes";

/** What a rule evaluator returns before the engine wraps it. */
export interface EvaluatorOutcome {
  status: "pass" | "fail" | "warning" | "not_applicable";
  message: string;
  explanation?: string;
  affectedNodeIds?: string[];
  severity?: RuleSeverity;
  suggestedFixes?: string[];
}

export type RuleEvaluator = (ctx: RuleContext) => EvaluatorOutcome;

// ---------- outcome helpers ----------

const P = (message: string, explanation = ""): EvaluatorOutcome => ({ status: "pass", message, explanation });
const F = (message: string, explanation: string, affectedNodeIds: string[] = [], severity?: RuleSeverity): EvaluatorOutcome => ({ status: "fail", message, explanation, affectedNodeIds, severity });
const W = (message: string, explanation: string, affectedNodeIds: string[] = [], severity?: RuleSeverity): EvaluatorOutcome => ({ status: "warning", message, explanation, affectedNodeIds, severity });
const NA = (message: string): EvaluatorOutcome => ({ status: "not_applicable", message });

// ---------- shared lookups ----------

const activeBlocks = (ctx: RuleContext): Block[] => ctx.project.blocks.filter((b) => b.status !== "excluded");
const matchBlock = (b: Block, kw: string[]) => kw.some((k) => `${b.id} ${b.name}`.toLowerCase().includes(k));
const blocksByKw = (ctx: RuleContext, kw: string[]) => activeBlocks(ctx).filter((b) => matchBlock(b, kw));
const requiredBlocksByKw = (ctx: RuleContext, kw: string[]) => blocksByKw(ctx, kw).filter((b) => b.status === "required");
const nodeIds = (blocks: Block[]) => blocks.map((b) => `block:${b.id}`);

const allTelemetry = (ctx: RuleContext) => [...ctx.input.telemetryContract.telemetryFields, ...ctx.input.telemetryContract.statusFields, ...ctx.input.telemetryContract.derivedFields];
const hasTelemetry = (ctx: RuleContext, kw: string[]) => allTelemetry(ctx).some((f) => kw.some((k) => f.name.toLowerCase().includes(k)));
const hasTest = (ctx: RuleContext, kw: string[]) => ctx.input.testPlan.testCases.some((t) => kw.some((k) => `${t.title} ${t.purpose}`.toLowerCase().includes(k)));
const hasPcb = (ctx: RuleContext, kw: string[]) => ctx.input.pcbConstraints.some((c) => kw.some((k) => `${c.title} ${c.category} ${c.description}`.toLowerCase().includes(k)));
const hasMech = (ctx: RuleContext, kw: string[]) => ctx.input.mechanicalConstraints.some((c) => kw.some((k) => `${c.title} ${c.category} ${c.description}`.toLowerCase().includes(k)));
const hasTestPoint = (ctx: RuleContext, kw: string[]) => ctx.project.testPoints.some((tp) => kw.some((k) => `${tp.label} ${tp.signal}`.toLowerCase().includes(k)));
const hasDqRule = (ctx: RuleContext, signal: string) => ctx.input.dataQualityRules.some((r) => `${r.signal} ${r.title}`.toLowerCase().includes(signal));
const decisionByKw = (ctx: RuleContext, kw: string[]) => ctx.decisions.find((d) => kw.some((k) => `${d.id} ${d.title} ${d.category}`.toLowerCase().includes(k)));
const laterThan = (ctx: RuleContext, stage: keyof typeof STAGE_TIMELINE) => STAGE_TIMELINE[ctx.currentStage] >= STAGE_TIMELINE[stage];

const RESOLVED_FEEDBACK = new Set(["accepted", "implemented", "verified", "rejected", "deferred"]);

// ---------- evaluators ----------

export const EVALUATORS: Record<string, RuleEvaluator> = {
  // ----- scope -----
  "RULE-SCOPE-001": (ctx) => {
    const b = requiredBlocksByKw(ctx, ["relay", "valve", "fan", "window", "grow light", "growlight", "actuat", "pump", "solenoid"]);
    return b.length ? F("Automation output block is required in the MVP.", "Bloomii MVP is sensing-only; automation/actuation is out of scope.", nodeIds(b), "critical") : P("No automation output blocks required.");
  },
  "RULE-SCOPE-002": (ctx) => {
    const b = blocksByKw(ctx, ["mains", "230v", "110v", "ac_", "triac", "ssr", "line voltage"]);
    return b.length ? F("A mains-voltage element is present.", "The MVP is USB low-voltage only; mains voltage is out of scope for all hardware stages.", nodeIds(b), "critical") : P("No mains-voltage elements found.");
  },
  "RULE-SCOPE-003": (ctx) => {
    const b = blocksByKw(ctx, ["camera", "cam_", "image sensor"]);
    const req = b.some((x) => x.status === "required");
    return b.length ? F("Camera is included in the MVP.", "Camera is excluded from the Bloomii MVP.", nodeIds(b), req ? "critical" : "error") : P("No camera block found.");
  },
  "RULE-SCOPE-004": (ctx) => {
    const b = blocksByKw(ctx, ["ph_", "ph sensor", "ec_", "conductivity", "co2", "co₂"]);
    if (!b.length) return P("No pH/EC/CO2 blocks found.");
    return { status: "fail", message: "pH/EC/CO2 sensing is included.", explanation: "pH/EC/CO2 are excluded from the MVP.", affectedNodeIds: nodeIds(b), severity: laterThan(ctx, "expert_review") ? "error" : "warning" };
  },
  "RULE-SCOPE-005": (ctx) => {
    const b = requiredBlocksByKw(ctx, ["pod", "smart pod", "wireless pod"]);
    if (!b.length) return P("No wireless smart-pod blocks required.");
    return { status: "fail", message: "Wireless smart pods are required in Rev 0.1.", explanation: "Wireless smart pods are deferred beyond Rev 0.1.", affectedNodeIds: nodeIds(b), severity: laterThan(ctx, "pcb_prep") ? "error" : "warning" };
  },

  // ----- power -----
  "RULE-PWR-001": (ctx) => blocksByKw(ctx, ["usb"]).length ? P("USB-C power input present.") : F("No USB-C power input block.", "Rev 0.1 requires a USB-C power input.", []),
  "RULE-PWR-002": (ctx) => {
    if (!blocksByKw(ctx, ["usb"]).length) return NA("No USB input present.");
    const cc = hasPcb(ctx, ["cc resistor", "cc1", "cc2", "usb-c cc", "configuration channel"]) || ctx.project.bom.some((c) => /cc\b|configuration channel/i.test(`${c.reference} ${c.candidatePart} ${c.notes ?? ""}`));
    return cc ? P("USB-C CC resistor design item present.") : W("USB-C sink CC resistor note/design item missing.", "A USB-C sink needs CC pulldown resistors to negotiate power.", []);
  },
  "RULE-PWR-003": (ctx) => (ctx.project.powerRails.some((r) => /3\.?3/.test(r.voltage)) || blocksByKw(ctx, ["3v3", "3.3", "regulator", "ldo"]).length) ? P("3.3V rail present.") : F("No 3.3V rail defined.", "The ESP32 and sensors need a 3.3V rail.", []),
  "RULE-PWR-004": (ctx) => {
    const hasBudget = ctx.input.powerConsumers.length > 0 && ctx.input.powerConsumers.some((c) => c.peakCurrentMa > 0);
    return hasBudget ? P("ESP32 peak-current budget captured.") : F("ESP32 peak-current budget missing.", "A peak-current budget is required before PCB to size the regulator and avoid brownouts.", []);
  },
  "RULE-PWR-005": (ctx) => (blocksByKw(ctx, ["regulator", "ldo"]).length || ctx.project.bom.some((c) => /regulator|ldo|buck/i.test(`${c.category} ${c.candidatePart}`))) ? P("Regulator candidate present.") : W("No regulator candidate selected.", "A regulator candidate is needed before schematic review.", []),
  "RULE-PWR-006": (ctx) => {
    const charger = blocksByKw(ctx, ["charg"]).concat(requiredBlocksByKw(ctx, ["batter"]));
    if (!charger.length) return P("Battery charger correctly deferred.");
    const d = decisionByKw(ctx, ["battery", "charg"]);
    const overridden = d?.status === "recommended_now" || d?.status === "decided";
    return overridden ? W("Battery charger present with an explicit decision override.", "A decision overrides the USB-first default — ensure battery compliance/safety are opened.", nodeIds(charger)) : F("Battery charger present without a decision override.", "Battery charging must be deferred unless a decision explicitly overrides the USB-first MVP.", nodeIds(charger));
  },
  "RULE-PWR-007": (ctx) => {
    const b = requiredBlocksByKw(ctx, ["solar", "pv "]);
    return b.length ? F("Solar charging required in the MVP.", "Solar charging is deferred for the MVP.", nodeIds(b)) : P("No solar charging required.");
  },
  "RULE-PWR-008": (ctx) => {
    const missing = ["5v", "3v3", "gnd"].filter((k) => !hasTestPoint(ctx, [k]) && !(k === "3v3" && hasTestPoint(ctx, ["3.3"])));
    return missing.length ? W(`Missing power test points: ${missing.join(", ").toUpperCase()}.`, "Power rail test points (5V, 3.3V, GND) are needed for bring-up.", []) : P("Power test points present.");
  },

  // ----- esp32 / rf -----
  "RULE-ESP-001": (ctx) => blocksByKw(ctx, ["esp32", "mcu", "wifi"]).length ? P("ESP32-class module present.") : F("No ESP32-class module.", "An ESP32-class Wi-Fi module is required.", []),
  "RULE-ESP-002": (ctx) => {
    const mcu = blocksByKw(ctx, ["esp32", "mcu", "wifi"]);
    if (!mcu.length) return NA("No MCU present.");
    const bareRf = ctx.project.bom.some((c) => /bare rf|transceiver ic|rf soc/i.test(`${c.candidatePart} ${c.notes ?? ""}`));
    return bareRf ? W("A bare RF chip appears to be used.", "Prefer a pre-certified module over a bare RF chip to reduce radio-compliance burden.", nodeIds(mcu)) : P("Using a module (not a bare RF chip).");
  },
  "RULE-ESP-003": (ctx) => hasPcb(ctx, ["antenna", "keepout", "rf"]) ? P("Antenna keepout constraint present.") : F("No antenna keepout constraint.", "An antenna keepout constraint is required for the Wi-Fi module.", []),
  "RULE-ESP-004": (ctx) => (blocksByKw(ctx, ["debug", "uart", "program", "header"]).length || hasTestPoint(ctx, ["uart", "en", "boot"])) ? P("ESP32 debug/programming access present.") : F("No ESP32 debug/programming access.", "Programming/debug access (UART + EN/BOOT) is required.", []),
  "RULE-ESP-005": (ctx) => {
    const pin = ctx.input.firmwareConfig.pins.soilAdc;
    return ADC2_PINS.includes(pin) ? F(`Soil ADC uses ADC2 pin (GPIO${pin}).`, "ADC2 is unusable while Wi-Fi is active — the soil ADC must be on an ADC1 pin.", []) : P("Soil ADC uses an ADC1-compatible pin.");
  },
  "RULE-ESP-006": (ctx) => {
    const strap = [0, 2, 5, 12, 15];
    const pins = ctx.input.firmwareConfig.pins;
    const used = Object.entries(pins).filter(([, v]) => typeof v === "number" && strap.includes(v));
    return used.length ? W(`Strapping pin(s) in use: ${used.map(([k, v]) => `${k}=GPIO${v}`).join(", ")}.`, "Document any strapping-pin usage (GPIO0/2/5/12/15) to avoid boot issues.", []) : P("No undocumented strapping-pin usage detected.");
  },

  // ----- temp/rh + humidity + light -----
  "RULE-TH-001": (ctx) => blocksByKw(ctx, ["temp", "humid", "rh"]).length ? P("Temp/RH sensor present.") : F("No temp/RH sensor.", "A temp/RH sensor is required.", []),
  "RULE-TH-002": (ctx) => blocksByKw(ctx, ["temp", "humid", "rh"]).length ? (hasMech(ctx, ["airflow", "vent", "temp", "humid"]) ? P("Temp/RH airflow constraint present.") : F("No airflow/mechanical constraint for temp/RH.", "Temp/RH accuracy needs an airflow/enclosure constraint.", [])) : NA("No temp/RH sensor."),
  "RULE-TH-003": (ctx) => blocksByKw(ctx, ["temp", "humid", "rh"]).length ? (hasMech(ctx, ["heat", "away from", "thermal", "mcu", "regulator"]) || hasPcb(ctx, ["thermal", "heat"]) ? P("Thermal isolation from heat sources noted.") : W("No note keeping temp/RH away from MCU/regulator heat.", "Self-heating from the MCU/regulator biases temp/RH readings.", [])) : NA("No temp/RH sensor."),
  "RULE-TH-004": (ctx) => blocksByKw(ctx, ["temp", "humid", "rh"]).length ? (hasTest(ctx, ["enclosure bias", "temp bias", "temperature bias"]) ? P("Temp/RH enclosure bias test present.") : W("No temp/RH enclosure bias test.", "An enclosure bias test is needed before greenhouse testing.", [])) : NA("No temp/RH sensor."),
  "RULE-HUM-001": (ctx) => hasTest(ctx, ["condensation", "humidity", "ingress"]) ? P("Humidity/condensation test present.") : W("No humidity/condensation test.", "A condensation/humidity test is needed before pilot.", []),
  "RULE-LIGHT-001": (ctx) => {
    const light = blocksByKw(ctx, ["light", "lux"]);
    if (!light.length) return NA("No light sensor (optional).");
    return hasMech(ctx, ["optical", "light", "lux", "window"]) ? P("Optical exposure constraint present.") : F("Light sensor lacks an optical exposure constraint.", "A light sensor needs an optical window/exposure constraint.", nodeIds(light));
  },
  "RULE-LIGHT-002": (ctx) => {
    const light = blocksByKw(ctx, ["light", "lux"]);
    if (!light.length) return NA("No light sensor.");
    const parClaim = allTelemetry(ctx).some((f) => /par|ppfd/i.test(f.name)) || light.some((b) => /par|ppfd/i.test(b.name));
    const parSensor = ctx.project.bom.some((c) => /par|ppfd|quantum/i.test(`${c.candidatePart} ${c.notes ?? ""}`));
    return parClaim && !parSensor ? F("PAR/PPFD is claimed without a suitable sensor.", "Do not claim PAR/PPFD unless a suitable quantum sensor is selected.", nodeIds(light)) : P("No unsupported PAR/PPFD claim.");
  },
  "RULE-LIGHT-003": (ctx) => blocksByKw(ctx, ["light", "lux"]).length ? (hasTest(ctx, ["saturation", "light satur"]) ? P("Light saturation test present.") : W("No light saturation test.", "A saturation test is needed if a light sensor is included.", [])) : NA("No light sensor."),

  // ----- soil -----
  "RULE-SOIL-001": (ctx) => blocksByKw(ctx, ["soil"]).length ? P("Soil probe present.") : F("No wired soil probe.", "A wired soil probe is the MVP differentiator.", []),
  "RULE-SOIL-002": (ctx) => {
    const conn = blocksByKw(ctx, ["soil"]).filter((b) => b.category === "connector" || /conn/i.test(b.name));
    if (!blocksByKw(ctx, ["soil"]).length) return NA("No soil probe.");
    if (!conn.length) return W("No dedicated soil connector block.", "Represent the soil probe connector (power/signal/GND).", []);
    const ports = conn.flatMap((c) => c.ports.map((p) => p.electricalType));
    const ok = ports.some((t) => t === "power") && ports.some((t) => t === "analog" || t === "gpio") && ports.some((t) => t === "ground");
    return ok ? P("Soil connector has power/signal/GND.") : W("Soil connector may lack power/signal/GND.", "Confirm the soil connector carries power, signal and GND (or document the alternative).", nodeIds(conn));
  },
  "RULE-SOIL-003": (ctx) => {
    if (!blocksByKw(ctx, ["soil"]).length) return NA("No soil probe.");
    const protection = blocksByKw(ctx, ["protect", "filter", "analog"]).length > 0 || hasPcb(ctx, ["soil", "analog protect"]);
    return protection ? P("Soil analog protection/filter present.") : F("Soil signal may reach the ESP32 ADC without protection.", "Add analog protection/filtering between the soil probe and the ESP32 ADC.", nodeIds(blocksByKw(ctx, ["soil"])));
  },
  "RULE-SOIL-004": (ctx) => blocksByKw(ctx, ["soil"]).length ? (hasTest(ctx, ["dry", "wet", "soil calibrat"]) ? P("Soil dry/wet test present.") : F("No soil dry/wet test.", "A dry/wet calibration test is required for the soil probe.", [])) : NA("No soil probe."),
  "RULE-SOIL-005": (ctx) => blocksByKw(ctx, ["soil"]).length ? (hasTest(ctx, ["soil type", "soil variation", "different soil"]) ? P("Soil type variation test present.") : W("No soil type variation test.", "A soil-type variation test is needed before pilot.", [])) : NA("No soil probe."),
  "RULE-SOIL-006": (ctx) => {
    if (!blocksByKw(ctx, ["soil"]).length) return NA("No soil probe.");
    const precise = allTelemetry(ctx).some((f) => /soil/i.test(f.name) && /(vwc|water_content|percent_water|absolute)/i.test(f.name));
    const categorical = hasDqRule(ctx, "soil") || allTelemetry(ctx).some((f) => /soil/i.test(f.name) && /(status|category|relative|band|raw)/i.test(f.name));
    return precise && !categorical ? F("Soil moisture is represented as precise water content.", "Represent soil moisture as relative categories, not precise volumetric water content.", []) : P("Soil moisture represented as relative categories/raw.");
  },
  "RULE-SOIL-007": (ctx) => blocksByKw(ctx, ["soil"]).length ? ((hasDqRule(ctx, "soil") || allTelemetry(ctx).some((f) => /soil/i.test(f.name) && /status/i.test(f.name))) ? P("Missing/implausible soil probe handling present.") : W("No missing/disconnected/implausible soil handling.", "Define soil probe missing/disconnected/implausible behaviour before pilot.", [])) : NA("No soil probe."),

  // ----- digital / analog -----
  "RULE-I2C-001": (ctx) => {
    const i2cDevices = blocksByKw(ctx, ["temp", "humid", "rh", "light", "lux"]);
    if (!i2cDevices.length) return NA("No I2C devices.");
    const pullups = hasPcb(ctx, ["pullup", "pull-up", "i2c pull"]) || ctx.project.bom.some((c) => /pull.?up/i.test(`${c.reference} ${c.notes ?? ""}`)) || blocksByKw(ctx, ["pullup"]).length > 0;
    return pullups ? P("I2C pullups present.") : W("No I2C pullups found.", "I2C needs pull-up resistors on SDA/SCL.", []);
  },
  "RULE-I2C-002": (ctx) => {
    const s = ctx.input.firmwareConfig.sensors;
    if (s.tempHumidity.enabled && s.light.enabled && s.tempHumidity.i2cAddress && s.tempHumidity.i2cAddress === s.light.i2cAddress) {
      return F(`I2C address conflict at ${s.tempHumidity.i2cAddress}.`, "Two I2C devices share the same address.", []);
    }
    return P("No I2C address conflict.");
  },
  "RULE-ADC-001": (ctx) => blocksByKw(ctx, ["soil"]).length ? ((hasDqRule(ctx, "soil") || ctx.input.electricalAssumptions.some((a) => /adc|soil/i.test(a.name))) ? P("Soil ADC range assumption present.") : W("No ADC range assumption for the soil input.", "Document the ADC range/scaling assumption for the soil input.", [])) : NA("No soil probe."),
  "RULE-ANALOG-001": (ctx) => blocksByKw(ctx, ["soil"]).length ? (hasPcb(ctx, ["soil", "analog"]) ? P("Analog soil route/layout constraint present.") : W("No analog soil route/layout constraint.", "Add an analog soil routing/layout constraint before PCB layout.", [])) : NA("No soil probe."),

  // ----- debug / test -----
  "RULE-DBG-001": (ctx) => (blocksByKw(ctx, ["uart", "program", "header", "debug"]).length || hasTestPoint(ctx, ["uart"])) ? P("UART/programming header present.") : F("No UART/programming header.", "A UART/programming header is required.", []),
  "RULE-DBG-002": (ctx) => (hasTestPoint(ctx, ["en", "boot"]) || blocksByKw(ctx, ["boot", "en pin"]).length) ? P("EN/BOOT access present.") : W("No EN/BOOT access.", "EN and BOOT access are needed for ESP32 bring-up.", []),
  "RULE-DBG-003": (ctx) => {
    const need: [string, string[]][] = [["rails", ["5v", "3v3", "3.3", "gnd"]], ["I2C", ["i2c", "sda", "scl"]], ["soil ADC", ["soil", "adc"]], ["UART", ["uart", "tx", "rx"]], ["EN", ["en"]], ["BOOT", ["boot"]]];
    const missing = need.filter(([, kw]) => !hasTestPoint(ctx, kw)).map(([label]) => label);
    return missing.length ? W(`Missing test points: ${missing.join(", ")}.`, "Provide test points for rails, I2C, soil ADC, UART, EN and BOOT.", []) : P("Required test points present.");
  },
  "RULE-DBG-004": (ctx) => hasMech(ctx, ["debug", "access", "service"]) ? P("Debug access after enclosure noted.") : W("No debug-access-after-enclosure plan.", "Keep debug access possible after enclosure assembly for prototype/pilot.", []),

  // ----- firmware -----
  "RULE-FW-001": (ctx) => ctx.project.pinMap.length > 0 ? P("Firmware pin map present.") : W("No pin map to match firmware against.", "Populate the pin map so the firmware skeleton can be checked against it.", []),
  "RULE-FW-002": (ctx) => (hasTelemetry(ctx, ["status", "sensor_status", "error", "flag"]) || ctx.input.dataQualityRules.length > 0) ? P("Sensor read-failure handling present.") : W("No sensor read-failure handling.", "Firmware must handle sensor read failures (status flags / data-quality rules).", []),
  "RULE-FW-003": (ctx) => (hasTelemetry(ctx, ["heartbeat", "uptime", "rssi"]) || ctx.input.firmwareConfig.watchdogEnabled) ? P("Wi-Fi reconnect/heartbeat behaviour present.") : W("No Wi-Fi reconnect/heartbeat behaviour.", "Define Wi-Fi reconnect/heartbeat behaviour before pilot.", []),

  // ----- telemetry -----
  "RULE-TEL-001": (ctx) => (ctx.input.telemetryContract.payloadVersion.trim() !== "" || hasTelemetry(ctx, ["payload_version"])) ? P("Telemetry payload_version present.") : F("Telemetry contract lacks payload_version.", "A payload_version is required for forward compatibility.", []),
  "RULE-TEL-002": (ctx) => hasTelemetry(ctx, ["firmware_version", "fw_version"]) ? P("Telemetry firmware_version present.") : W("Telemetry lacks firmware_version.", "Include firmware_version in telemetry.", []),
  "RULE-TEL-003": (ctx) => hasTelemetry(ctx, ["status", "sensor_status", "quality", "flag"]) ? P("Telemetry sensor_status present.") : W("Telemetry lacks sensor_status.", "Include a sensor_status (or equivalent) field.", []),
  "RULE-TEL-004": (ctx) => ctx.input.telemetryContract.freshnessRules.length > 0 ? P("Freshness rules present.") : W("No stale/offline freshness rules.", "Define stale/offline freshness rules.", []),
  "RULE-TEL-005": (ctx) => {
    const missing = getTelemetryFieldsWithoutHardwareSource(ctx.index);
    return missing.length ? F(`${missing.length} telemetry field(s) have no hardware/firmware source.`, "Every telemetry field must map to a hardware/firmware source.", missing.map((n) => n.id)) : P("All telemetry fields have a source.");
  },

  // ----- pcb / mechanical -----
  "RULE-PCB-001": (ctx) => ctx.input.pcbConstraints.length > 0 ? P("PCB constraints present.") : F("No PCB constraints.", "PCB layout constraints are required before PCB layout.", []),
  "RULE-PCB-002": (ctx) => blocksByKw(ctx, ["soil"]).length ? (hasPcb(ctx, ["soil", "edge", "strain"]) ? P("Soil connector edge/strain-relief constraint present.") : W("No soil connector edge/strain-relief constraint.", "Add an edge/strain-relief constraint for the soil connector.", [])) : NA("No soil probe."),
  "RULE-PCB-003": (ctx) => blocksByKw(ctx, ["usb"]).length ? (hasPcb(ctx, ["usb", "water", "mechanical"]) || hasMech(ctx, ["usb", "water"]) ? P("USB-C mechanical/water constraint present.") : W("No USB-C mechanical/water-path constraint.", "Add a USB-C mechanical/water-ingress constraint.", [])) : NA("No USB input."),
  "RULE-PCB-004": (ctx) => (hasMech(ctx, ["mount", "enclosure"]) || ctx.input.pcbConstraints.some((c) => /mount|enclosure/i.test(`${c.title} ${c.category}`))) ? P("Mounting/enclosure assumptions present.") : W("No mounting/enclosure assumptions.", "Capture mounting/enclosure assumptions before layout.", []),
  "RULE-MECH-001": (ctx) => blocksByKw(ctx, ["temp", "humid", "rh"]).length ? (hasMech(ctx, ["airflow", "vent"]) ? P("Enclosure airflow plan present.") : F("No enclosure airflow plan for temp/RH.", "An airflow plan is required for the temp/RH sensor.", [])) : NA("No temp/RH sensor."),
  "RULE-MECH-002": (ctx) => hasMech(ctx, ["condensation", "drain", "moisture path"]) ? P("Condensation path review present.") : W("No condensation path review.", "Review the condensation path before greenhouse testing.", []),
  "RULE-MECH-003": (ctx) => hasMech(ctx, ["antenna", "metal", "wet cable"]) ? P("Antenna placement considers greenhouse proximity.") : W("No antenna placement note for greenhouse metal/wet cables.", "Consider greenhouse metal/wet-cable proximity for antenna placement.", []),

  // ----- traceability -----
  "RULE-TRACE-001": (ctx) => {
    const musts = ctx.input.traceabilityRequirements.filter((r) => r.priority === "must" && r.relatedBlockIds.length === 0 && r.relatedComponentIds.length === 0 && r.relatedFirmwareModuleIds.length === 0);
    return musts.length ? F(`${musts.length} must requirement(s) lack implementation links.`, "Must requirements need implementation links.", musts.map((r) => `requirement:${r.id}`)) : P("Must requirements have implementation links.");
  },
  "RULE-TRACE-002": (ctx) => {
    const uncovered = getRequirementsWithoutTests(ctx.index).filter((n) => ctx.input.traceabilityRequirements.find((r) => `requirement:${r.id}` === n.id)?.priority === "must");
    return uncovered.length ? F(`${uncovered.length} must requirement(s) have no verifying test.`, "Must requirements need verification tests.", uncovered.map((n) => n.id)) : P("Must requirements have verification tests.");
  },
  "RULE-TRACE-003": (ctx) => {
    const orphans = getTestsWithoutRequirements(ctx.index);
    return orphans.length ? W(`${orphans.length} test(s) link to no requirement or FMEA.`, "Tests should link to a requirement or FMEA item.", orphans.map((n) => n.id)) : P("Tests link to requirements/FMEA.");
  },
  "RULE-TRACE-004": (ctx) => {
    const orphanBlocks = getBlocksWithoutRequirements(ctx.index);
    return orphanBlocks.length ? W(`${orphanBlocks.length} block(s) link to no requirement.`, "Hardware blocks should link to requirements.", orphanBlocks.map((n) => n.id)) : P("Blocks link to requirements.");
  },
  "RULE-TRACE-005": (ctx) => {
    const violations = getExcludedFeatureViolations(ctx.index, ctx.project.hardExclusions);
    return violations.length ? F(`${violations.length} excluded feature(s) present as required blocks.`, "Scope exclusions must be explicitly represented and not present as required hardware.", violations.map((n) => n.id)) : P("Scope exclusions are consistent.");
  },

  // ----- fmea / risk -----
  "RULE-FMEA-001": (ctx) => ctx.input.fmeaItems.length > 0 ? P("FMEA present.") : F("No FMEA.", "An FMEA is required before PCB prep.", []),
  "RULE-FMEA-002": (ctx) => {
    const crit = getCriticalFmeaWithoutMitigation(ctx.index);
    return crit.length ? F(`${crit.length} critical FMEA item(s) lack mitigation.`, "Critical FMEA items require mitigation before PCB manufacture.", crit.map((n) => n.id)) : P("Critical FMEA items are mitigated.");
  },
  "RULE-FMEA-003": (ctx) => {
    const high = ctx.input.fmeaItems.filter((f) => f.criticality === "high" && f.linkedTestCaseIds.length === 0 && f.mitigationStatus !== "verified");
    return high.length ? W(`${high.length} high FMEA item(s) lack a linked test or accepted risk.`, "High FMEA items need a linked test or accepted risk before pilot.", high.map((f) => `fmea_item:${f.id}`)) : P("High FMEA items have tests/accepted risk.");
  },
  "RULE-FMEA-004": (ctx) => {
    if (!ctx.input.fmeaItems.length) return NA("No FMEA.");
    const covered = ctx.input.fmeaItems.some((f) => f.linkedTestCaseIds.length > 0);
    return covered ? P("FMEA top risks appear in the test plan.") : W("FMEA top risks are not in the test plan.", "Link the top FMEA risks to test cases.", []);
  },

  // ----- expert feedback -----
  "RULE-EXP-001": (ctx) => {
    const crit = ctx.input.expertFeedbackItems.filter((f) => f.severity === "critical" && !RESOLVED_FEEDBACK.has(f.status));
    return crit.length ? F(`${crit.length} critical expert feedback item(s) unresolved.`, "Critical expert feedback must be resolved or explicitly accepted before PCB.", crit.map((f) => `expert_feedback:${f.id}`)) : P("Critical expert feedback resolved/accepted.");
  },
  "RULE-EXP-002": (ctx) => {
    const major = ctx.input.expertFeedbackItems.filter((f) => f.severity === "major" && f.status === "new");
    return major.length ? W(`${major.length} major expert feedback item(s) have no decision.`, "Major expert feedback needs a decision before PCB.", major.map((f) => `expert_feedback:${f.id}`)) : P("Major expert feedback has decisions.");
  },
  "RULE-EXP-003": (ctx) => {
    if (!ctx.input.expertFeedbackItems.length) return NA("No expert feedback yet.");
    const logged = ctx.input.expertFeedbackItems.some((f) => f.resolutionNotes.trim() !== "" || RESOLVED_FEEDBACK.has(f.status));
    return logged ? P("Expert review response log started.") : W("No expert review response log.", "A response log is required before a Rev 0.2 release.", []);
  },

  // ----- revision -----
  "RULE-REV-001": (ctx) => ctx.currentRevision ? P("Current revision defined.") : F("No current revision.", "A current hardware revision is required.", []),
  "RULE-REV-002": (ctx) => ctx.currentRevision ? (ctx.currentRevision.releaseNotes.trim() !== "" ? P("Release notes present.") : W("No release notes for the current revision.", "Release notes are required before the expert-review export.", [])) : NA("No current revision."),
  "RULE-REV-003": (ctx) => {
    const noReason = ctx.input.hardwareChanges.filter((c) => c.reason == null || `${c.beforeSummary}${c.afterSummary}`.trim() === "");
    return noReason.length ? W(`${noReason.length} change(s) lack a rationale.`, "Design changes require a rationale.", noReason.map((c) => `change:${c.id}`)) : P("Changes have rationale.");
  },
  "RULE-REV-004": (ctx) => {
    const impactful = ctx.input.hardwareChanges.filter((c) => c.affectedArtifactTypes.some((t) => /pin|component|connector/i.test(String(t))) && c.testsAffected.length === 0);
    return impactful.length ? W(`${impactful.length} pin/component/connector change(s) have no impacted tests.`, "Pin/component/connector changes require impacted tests.", impactful.map((c) => `change:${c.id}`)) : P("Impactful changes list impacted tests.");
  },

  // ----- bring-up / pilot -----
  "RULE-BU-001": (ctx) => ctx.input.bringupChecklist.length > 0 ? P("Bring-up checklist present.") : W("No bring-up checklist.", "A bring-up checklist is needed before PCB arrival.", []),
  "RULE-BU-002": (ctx) => ctx.input.prototypeDevices.length > 0 ? P("Device registry present.") : W("No device registry.", "A device registry is required before pilot units.", []),
  "RULE-PILOT-001": (ctx) => {
    const stop = ctx.input.pilotPack.riskGates.filter((g) => g.status === "stop");
    return stop.length ? F(`${stop.length} pilot stop gate(s) active.`, "The pilot pack cannot be 'go' with unresolved stop gates.", []) : P("No active pilot stop gates.");
  },
  "RULE-PILOT-002": (ctx) => {
    const labels = ctx.input.pilotPack.qaProcedure.map((q) => q.label.toLowerCase()).join(" | ");
    const need = ["power", "flash", "sensor", "wifi", "telemetry", "enclosure", "label"];
    const missing = need.filter((k) => !labels.includes(k) && !(k === "wifi" && labels.includes("wi-fi")));
    return missing.length ? W(`Pilot QA missing coverage: ${missing.join(", ")}.`, "Pilot QA must cover power, flashing, sensors, Wi-Fi, telemetry, enclosure and label.", []) : P("Pilot QA covers the required checks.");
  },

  // ----- compliance awareness -----
  "RULE-COMP-001": (ctx) => {
    if (!blocksByKw(ctx, ["esp32", "wifi", "ble"]).length) return NA("No Wi-Fi/BLE hardware.");
    const red = ctx.input.complianceAreas.find((a) => /red|radio/i.test(`${a.id} ${a.name}`));
    return red && red.status !== "not_started" ? P("Radio compliance awareness item present.") : F("No radio compliance awareness for Wi-Fi/BLE.", "Wi-Fi/BLE hardware needs a radio (RED) compliance awareness item.", []);
  },
  "RULE-COMP-002": (ctx) => {
    const claimed = ctx.input.enclosureConcept.ipTarget === "ip54_candidate" || ctx.input.enclosureConcept.ipTarget === "ip65_future";
    if (!claimed) return P("No IP rating claimed.");
    const area = ctx.input.complianceAreas.find((a) => /enclosure|ip/i.test(a.name));
    const evidence = area?.status === "evidence_collecting" || area?.status === "reviewed";
    return evidence ? P("IP claim backed by evidence tracking.") : W("IP rating claimed without test evidence.", "IP rating claims require test evidence — keep to 'splash-resistant' until tested.", []);
  },
  "RULE-COMP-003": (ctx) => {
    const charger = blocksByKw(ctx, ["charg"]).concat(requiredBlocksByKw(ctx, ["batter"]));
    return charger.length ? W("Battery charger triggers battery compliance.", "A battery charger triggers battery safety/shipping/compliance considerations.", nodeIds(charger)) : P("No battery charger present.");
  },
  "RULE-COMP-004": (ctx) => {
    const area = ctx.input.complianceAreas.find((a) => /user manual|warning/i.test(a.name));
    const done = area && area.status !== "not_started";
    return done ? P("User/pilot warning notes addressed.") : W("No user/pilot warning notes.", "Draft conservative user/pilot warning notes before pilot.", []);
  },
};
