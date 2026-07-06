import type {
  BlockingStage,
  DesignRule,
  RuleCategory,
  RuleSeverity,
  RuleStage,
} from "./ruleTypes";

/**
 * The default Bloomii design-rule set (~80 rules). Each rule's evaluatorKey maps
 * to a function in ruleEvaluators.ts. Conservative, hardware-only, deterministic.
 */

const CONCEPT_UP: RuleStage[] = ["concept", "module_prototype", "expert_review", "pcb_prep", "pcb_bringup", "greenhouse_test", "pilot_prep"];
const REVIEW_UP: RuleStage[] = ["expert_review", "pcb_prep", "pcb_bringup", "greenhouse_test", "pilot_prep"];
const PCB_UP: RuleStage[] = ["pcb_prep", "pcb_bringup", "greenhouse_test", "pilot_prep"];
const BRINGUP_UP: RuleStage[] = ["pcb_bringup", "greenhouse_test", "pilot_prep"];
const GREENHOUSE_UP: RuleStage[] = ["greenhouse_test", "pilot_prep"];
const PILOT: RuleStage[] = ["pilot_prep"];

interface Row {
  code: string;
  category: RuleCategory;
  title: string;
  severity: RuleSeverity;
  blocking: BlockingStage;
  stages: RuleStage[];
  rationale: string;
  fixes: string[];
  reqs?: string[];
}

const ROWS: Row[] = [
  // scope
  { code: "RULE-SCOPE-001", category: "scope_control", title: "MVP shall not include automation outputs", severity: "critical", blocking: "expert_review", stages: CONCEPT_UP, rationale: "Bloomii MVP is sensing-only; actuation adds safety, mains and compliance scope.", fixes: ["Remove relay/valve/fan/window/grow-light control blocks from required scope."] },
  { code: "RULE-SCOPE-002", category: "scope_control", title: "MVP shall not include mains voltage", severity: "critical", blocking: "expert_review", stages: CONCEPT_UP, rationale: "USB low-voltage only keeps the product out of mains-safety scope.", fixes: ["Remove any mains-voltage block/net/component."] },
  { code: "RULE-SCOPE-003", category: "scope_control", title: "Camera excluded from MVP", severity: "error", blocking: "expert_review", stages: CONCEPT_UP, rationale: "Camera is out of MVP scope.", fixes: ["Exclude the camera block."] },
  { code: "RULE-SCOPE-004", category: "scope_control", title: "pH/EC/CO2 excluded from MVP", severity: "warning", blocking: "pcb_prep", stages: CONCEPT_UP, rationale: "pH/EC/CO2 sensing is deferred.", fixes: ["Defer pH/EC/CO2 sensing."] },
  { code: "RULE-SCOPE-005", category: "scope_control", title: "Wireless smart pods deferred", severity: "warning", blocking: "pcb_prep", stages: CONCEPT_UP, rationale: "Wireless smart pods are deferred beyond Rev 0.1.", fixes: ["Defer wireless smart pods."] },
  // power
  { code: "RULE-PWR-001", category: "power", title: "USB-C power input required for Rev 0.1", severity: "error", blocking: "pcb_prep", stages: CONCEPT_UP, rationale: "USB-C is the Rev 0.1 power source.", fixes: ["Add a USB-C power input block."] },
  { code: "RULE-PWR-002", category: "power", title: "USB-C sink requires CC resistor design item", severity: "warning", blocking: "pcb_prep", stages: REVIEW_UP, rationale: "A USB-C sink needs CC pulldowns to draw power.", fixes: ["Add CC1/CC2 pulldown resistors (5.1k)."] },
  { code: "RULE-PWR-003", category: "power", title: "3.3V rail required", severity: "error", blocking: "pcb_prep", stages: CONCEPT_UP, rationale: "The ESP32 and sensors run on 3.3V.", fixes: ["Define the 3.3V rail and regulator."] },
  { code: "RULE-PWR-004", category: "power", title: "ESP32 peak-current budget required before PCB", severity: "error", blocking: "pcb_prep", stages: REVIEW_UP, rationale: "Peak current sizing avoids brownouts during Wi-Fi transmit.", fixes: ["Add power consumers with peak currents in the Electrical Budget."] },
  { code: "RULE-PWR-005", category: "power", title: "Regulator candidate required before schematic review", severity: "warning", blocking: "expert_review", stages: REVIEW_UP, rationale: "A regulator candidate anchors the power design.", fixes: ["Select a regulator candidate."] },
  { code: "RULE-PWR-006", category: "power", title: "Battery charger deferred unless decision overrides", severity: "error", blocking: "pcb_prep", stages: CONCEPT_UP, rationale: "Battery charging adds safety, shipping and compliance scope.", fixes: ["Defer the battery charger, or record an explicit decision override."] },
  { code: "RULE-PWR-007", category: "power", title: "Solar charging deferred for MVP", severity: "warning", blocking: "pcb_prep", stages: CONCEPT_UP, rationale: "Solar charging is out of MVP scope.", fixes: ["Defer solar charging."] },
  { code: "RULE-PWR-008", category: "power", title: "Power test points required: 5V, 3.3V, GND", severity: "warning", blocking: "bringup", stages: PCB_UP, rationale: "Rail test points are needed for bring-up.", fixes: ["Add 5V, 3.3V and GND test points."] },
  // esp32 / rf
  { code: "RULE-ESP-001", category: "esp32_mcu", title: "ESP32-class module required", severity: "error", blocking: "expert_review", stages: CONCEPT_UP, rationale: "An ESP32-class module provides Wi-Fi + compute.", fixes: ["Add an ESP32-class module block."] },
  { code: "RULE-ESP-002", category: "rf_antenna", title: "Prefer pre-certified module over bare RF chip", severity: "warning", blocking: "pcb_prep", stages: REVIEW_UP, rationale: "A pre-certified module reduces radio-compliance burden.", fixes: ["Use a pre-certified ESP32 module."] },
  { code: "RULE-ESP-003", category: "rf_antenna", title: "Antenna keepout constraint required", severity: "error", blocking: "pcb_prep", stages: REVIEW_UP, rationale: "Antenna keepout preserves radio performance and approval.", fixes: ["Add an antenna keepout PCB constraint."] },
  { code: "RULE-ESP-004", category: "esp32_mcu", title: "ESP32 debug/programming access required", severity: "error", blocking: "bringup", stages: PCB_UP, rationale: "UART + EN/BOOT are needed to flash and debug.", fixes: ["Add UART header + EN/BOOT access."] },
  { code: "RULE-ESP-005", category: "esp32_mcu", title: "Soil ADC must use ADC1 pin if Wi-Fi active", severity: "critical", blocking: "pcb_prep", stages: REVIEW_UP, rationale: "ADC2 is unusable while Wi-Fi is active.", fixes: ["Move the soil ADC to an ADC1-capable GPIO."] },
  { code: "RULE-ESP-006", category: "esp32_mcu", title: "Avoid undocumented strapping-pin usage", severity: "warning", blocking: "pcb_prep", stages: REVIEW_UP, rationale: "Strapping pins affect boot mode.", fixes: ["Document or avoid GPIO0/2/5/12/15 usage."] },
  // temp/rh + humidity + light
  { code: "RULE-TH-001", category: "temp_humidity", title: "Temp/RH sensor required", severity: "error", blocking: "expert_review", stages: CONCEPT_UP, rationale: "Temp/RH is a core sensing signal.", fixes: ["Add a temp/RH sensor block."] },
  { code: "RULE-TH-002", category: "temp_humidity", title: "Temp/RH airflow/mechanical constraint required", severity: "warning", blocking: "greenhouse_test", stages: PCB_UP, rationale: "Airflow keeps temp/RH readings representative.", fixes: ["Add a temp/RH airflow constraint."] },
  { code: "RULE-TH-003", category: "temp_humidity", title: "Temp/RH away from MCU/regulator heat", severity: "warning", blocking: "pcb_prep", stages: PCB_UP, rationale: "Self-heating biases temp/RH.", fixes: ["Place temp/RH away from heat sources; add a note."] },
  { code: "RULE-TH-004", category: "temp_humidity", title: "Temp/RH enclosure bias test required before greenhouse", severity: "warning", blocking: "greenhouse_test", stages: GREENHOUSE_UP, rationale: "Enclosure bias must be characterised.", fixes: ["Add a temp/RH enclosure bias test."] },
  { code: "RULE-HUM-001", category: "temp_humidity", title: "Humidity/condensation test required before pilot", severity: "warning", blocking: "pilot", stages: PILOT, rationale: "Condensation risks reliability.", fixes: ["Add a condensation/humidity test."] },
  { code: "RULE-LIGHT-001", category: "light_sensor", title: "Light sensor optical exposure constraint required", severity: "error", blocking: "greenhouse_test", stages: PCB_UP, rationale: "A light sensor needs an optical window.", fixes: ["Add an optical exposure/window constraint."] },
  { code: "RULE-LIGHT-002", category: "light_sensor", title: "Do not claim PAR/PPFD unless suitable sensor selected", severity: "error", blocking: "expert_review", stages: CONCEPT_UP, rationale: "PAR/PPFD needs a quantum sensor.", fixes: ["Remove PAR/PPFD claims or select a suitable sensor."] },
  { code: "RULE-LIGHT-003", category: "light_sensor", title: "Light saturation test required if light sensor included", severity: "warning", blocking: "greenhouse_test", stages: GREENHOUSE_UP, rationale: "Saturation limits usable range.", fixes: ["Add a light saturation test."] },
  // soil
  { code: "RULE-SOIL-001", category: "soil_probe", title: "One wired soil probe required for MVP", severity: "error", blocking: "expert_review", stages: CONCEPT_UP, rationale: "The wired soil probe is the MVP differentiator.", fixes: ["Add a wired soil probe block."] },
  { code: "RULE-SOIL-002", category: "soil_probe", title: "Soil connector must include power/signal/GND", severity: "warning", blocking: "pcb_prep", stages: PCB_UP, rationale: "The connector must carry the probe interface.", fixes: ["Define power/signal/GND on the soil connector."] },
  { code: "RULE-SOIL-003", category: "analog", title: "Soil signal must not reach ESP32 ADC without protection", severity: "error", blocking: "pcb_prep", stages: REVIEW_UP, rationale: "External analog signals need protection/filtering.", fixes: ["Add analog protection/filtering before the ADC."] },
  { code: "RULE-SOIL-004", category: "soil_probe", title: "Soil dry/wet test required", severity: "error", blocking: "bringup", stages: PCB_UP, rationale: "Dry/wet calibration validates the probe path.", fixes: ["Add a soil dry/wet calibration test."] },
  { code: "RULE-SOIL-005", category: "soil_probe", title: "Soil type variation test required before pilot", severity: "warning", blocking: "pilot", stages: PILOT, rationale: "Soil type affects readings.", fixes: ["Add a soil-type variation test."] },
  { code: "RULE-SOIL-006", category: "soil_probe", title: "Soil moisture as relative categories, not precise water content", severity: "error", blocking: "expert_review", stages: CONCEPT_UP, rationale: "A single wired probe cannot claim precise VWC.", fixes: ["Represent soil moisture as relative categories/raw."] },
  { code: "RULE-SOIL-007", category: "soil_probe", title: "Missing/disconnected/implausible probe behaviour required", severity: "warning", blocking: "pilot", stages: GREENHOUSE_UP, rationale: "Robust handling avoids misleading readings.", fixes: ["Define missing/disconnected/implausible soil handling."] },
  // digital / analog
  { code: "RULE-I2C-001", category: "digital_bus", title: "I2C pullups required", severity: "warning", blocking: "pcb_prep", stages: REVIEW_UP, rationale: "I2C needs SDA/SCL pull-ups.", fixes: ["Add I2C pull-up resistors."] },
  { code: "RULE-I2C-002", category: "digital_bus", title: "No unresolved I2C address conflict", severity: "error", blocking: "pcb_prep", stages: REVIEW_UP, rationale: "Address collisions break the bus.", fixes: ["Resolve the I2C address conflict (alt address / mux)."] },
  { code: "RULE-ADC-001", category: "analog", title: "ADC range assumption required for soil input", severity: "warning", blocking: "pcb_prep", stages: PCB_UP, rationale: "ADC scaling must be documented.", fixes: ["Document the soil ADC range/scaling assumption."] },
  { code: "RULE-ANALOG-001", category: "analog", title: "Analog soil route/layout constraint required before PCB", severity: "warning", blocking: "pcb_prep", stages: PCB_UP, rationale: "Analog routing affects soil accuracy.", fixes: ["Add an analog soil routing constraint."] },
  // debug / test
  { code: "RULE-DBG-001", category: "debug_test", title: "UART/programming header required", severity: "error", blocking: "bringup", stages: PCB_UP, rationale: "Programming access is essential.", fixes: ["Add a UART/programming header."] },
  { code: "RULE-DBG-002", category: "debug_test", title: "EN/BOOT access required for ESP32 bring-up", severity: "warning", blocking: "bringup", stages: PCB_UP, rationale: "EN/BOOT control flashing and reset.", fixes: ["Expose EN and BOOT (test points/header)."] },
  { code: "RULE-DBG-003", category: "debug_test", title: "Test points for rails, I2C, soil ADC, UART, EN, BOOT", severity: "warning", blocking: "bringup", stages: PCB_UP, rationale: "Test points speed up bring-up.", fixes: ["Add the missing test points."] },
  { code: "RULE-DBG-004", category: "debug_test", title: "Debug access after enclosure assembly", severity: "warning", blocking: "greenhouse_test", stages: GREENHOUSE_UP, rationale: "Field debugging needs access.", fixes: ["Plan debug access through the enclosure."] },
  // firmware
  { code: "RULE-FW-001", category: "firmware", title: "Firmware skeleton must match pin map", severity: "warning", blocking: "bringup", stages: PCB_UP, rationale: "Mismatched pins fail bring-up.", fixes: ["Populate the pin map and align the firmware skeleton."] },
  { code: "RULE-FW-002", category: "firmware", title: "Firmware must handle sensor read failure", severity: "warning", blocking: "bringup", stages: BRINGUP_UP, rationale: "Sensor failures must degrade gracefully.", fixes: ["Add sensor status flags / data-quality handling."] },
  { code: "RULE-FW-003", category: "firmware", title: "Wi-Fi reconnect/heartbeat behaviour required before pilot", severity: "warning", blocking: "pilot", stages: BRINGUP_UP, rationale: "Connectivity must self-heal.", fixes: ["Define Wi-Fi reconnect + heartbeat behaviour."] },
  // telemetry
  { code: "RULE-TEL-001", category: "telemetry", title: "Telemetry must include payload_version", severity: "error", blocking: "pcb_prep", stages: REVIEW_UP, rationale: "Versioning enables forward compatibility.", fixes: ["Add payload_version to the contract."] },
  { code: "RULE-TEL-002", category: "telemetry", title: "Telemetry must include firmware_version", severity: "warning", blocking: "pilot", stages: REVIEW_UP, rationale: "Firmware version aids field diagnosis.", fixes: ["Add firmware_version to telemetry."] },
  { code: "RULE-TEL-003", category: "telemetry", title: "Telemetry must include sensor_status or equivalent", severity: "warning", blocking: "pilot", stages: REVIEW_UP, rationale: "Consumers need data-quality signals.", fixes: ["Add a sensor_status field."] },
  { code: "RULE-TEL-004", category: "telemetry", title: "Stale/offline freshness rules required", severity: "warning", blocking: "pilot", stages: PCB_UP, rationale: "Freshness prevents acting on stale data.", fixes: ["Define stale/offline freshness rules."] },
  { code: "RULE-TEL-005", category: "telemetry", title: "Telemetry fields must have hardware/firmware source", severity: "error", blocking: "pcb_prep", stages: REVIEW_UP, rationale: "Fields without a source are fictional.", fixes: ["Map each telemetry field to a hardware/firmware source."] },
  // pcb / mechanical
  { code: "RULE-PCB-001", category: "pcb_layout", title: "PCB constraints required before PCB layout", severity: "error", blocking: "pcb_prep", stages: PCB_UP, rationale: "Constraints guide layout.", fixes: ["Capture PCB layout constraints."] },
  { code: "RULE-PCB-002", category: "pcb_layout", title: "Soil connector edge/strain-relief constraint required", severity: "warning", blocking: "pcb_prep", stages: PCB_UP, rationale: "The soil cable needs strain relief.", fixes: ["Add a soil connector edge/strain-relief constraint."] },
  { code: "RULE-PCB-003", category: "pcb_layout", title: "USB-C mechanical/water path constraint required", severity: "warning", blocking: "pcb_prep", stages: PCB_UP, rationale: "USB opening is a water path.", fixes: ["Add a USB-C mechanical/water-path constraint."] },
  { code: "RULE-PCB-004", category: "pcb_layout", title: "Mounting/enclosure assumptions required before layout", severity: "warning", blocking: "pcb_prep", stages: PCB_UP, rationale: "Mounting affects placement.", fixes: ["Capture mounting/enclosure assumptions."] },
  { code: "RULE-MECH-001", category: "mechanical", title: "Enclosure airflow plan required for temp/RH", severity: "error", blocking: "greenhouse_test", stages: PCB_UP, rationale: "Airflow keeps temp/RH accurate.", fixes: ["Add an enclosure airflow plan."] },
  { code: "RULE-MECH-002", category: "mechanical", title: "Condensation path review required before greenhouse testing", severity: "warning", blocking: "greenhouse_test", stages: GREENHOUSE_UP, rationale: "Condensation harms electronics.", fixes: ["Review the condensation/drain path."] },
  { code: "RULE-MECH-003", category: "rf_antenna", title: "Antenna placement must consider greenhouse metal/wet cables", severity: "warning", blocking: "greenhouse_test", stages: PCB_UP, rationale: "Nearby metal/water detunes antennas.", fixes: ["Note antenna placement vs greenhouse metal/wet cables."] },
  // traceability
  { code: "RULE-TRACE-001", category: "traceability", title: "Must requirements need implementation links", severity: "error", blocking: "expert_review", stages: REVIEW_UP, rationale: "Uncovered must requirements are a review gap.", fixes: ["Link must requirements to implementation."] },
  { code: "RULE-TRACE-002", category: "traceability", title: "Must requirements need verification tests", severity: "error", blocking: "expert_review", stages: REVIEW_UP, rationale: "Must requirements must be verifiable.", fixes: ["Link must requirements to tests."] },
  { code: "RULE-TRACE-003", category: "traceability", title: "Tests should link to requirements or FMEA", severity: "warning", blocking: "none", stages: REVIEW_UP, rationale: "Orphan tests lack purpose traceability.", fixes: ["Link tests to a requirement or FMEA item."] },
  { code: "RULE-TRACE-004", category: "traceability", title: "Hardware blocks should link to requirements", severity: "warning", blocking: "none", stages: REVIEW_UP, rationale: "Blocks should trace to a need.", fixes: ["Link blocks to requirements."] },
  { code: "RULE-TRACE-005", category: "traceability", title: "Scope exclusions should be explicitly represented", severity: "error", blocking: "expert_review", stages: CONCEPT_UP, rationale: "Excluded features must not appear as required hardware.", fixes: ["Remove excluded features from required hardware."] },
  // fmea / risk
  { code: "RULE-FMEA-001", category: "fmea_risk", title: "FMEA required before PCB prep", severity: "error", blocking: "pcb_prep", stages: REVIEW_UP, rationale: "FMEA surfaces failure modes before committing to a PCB.", fixes: ["Seed the hardware FMEA."] },
  { code: "RULE-FMEA-002", category: "fmea_risk", title: "Critical FMEA items require mitigation before PCB manufacture", severity: "critical", blocking: "pcb_manufacture", stages: PCB_UP, rationale: "Unmitigated critical failure modes are a stop.", fixes: ["Add mitigations to critical FMEA items."] },
  { code: "RULE-FMEA-003", category: "fmea_risk", title: "High FMEA items need linked test or accepted risk before pilot", severity: "warning", blocking: "pilot", stages: PCB_UP, rationale: "High risks need coverage or acceptance.", fixes: ["Link a test or accept the risk for high FMEA items."] },
  { code: "RULE-FMEA-004", category: "fmea_risk", title: "FMEA top risks should appear in test plan", severity: "warning", blocking: "none", stages: PCB_UP, rationale: "Top risks should be tested.", fixes: ["Link top FMEA risks to test cases."] },
  // expert feedback
  { code: "RULE-EXP-001", category: "expert_feedback", title: "Critical expert feedback resolved/accepted before PCB", severity: "critical", blocking: "pcb_prep", stages: REVIEW_UP, rationale: "Critical feedback must be closed before committing.", fixes: ["Resolve, defer with rationale, or accept the risk."] },
  { code: "RULE-EXP-002", category: "expert_feedback", title: "Major expert feedback must have decision before PCB", severity: "warning", blocking: "pcb_prep", stages: REVIEW_UP, rationale: "Major feedback needs a founder decision.", fixes: ["Record a decision for the major feedback."] },
  { code: "RULE-EXP-003", category: "expert_feedback", title: "Expert review response log required before Rev 0.2 release", severity: "warning", blocking: "none", stages: REVIEW_UP, rationale: "A response log closes the loop.", fixes: ["Start the expert review response log."] },
  // revision
  { code: "RULE-REV-001", category: "revision_control", title: "Current revision required", severity: "error", blocking: "expert_review", stages: CONCEPT_UP, rationale: "A current revision anchors the design.", fixes: ["Create the current hardware revision."] },
  { code: "RULE-REV-002", category: "revision_control", title: "Release notes required before expert review export", severity: "warning", blocking: "expert_review", stages: REVIEW_UP, rationale: "Release notes make the revision reviewable.", fixes: ["Generate release notes for the current revision."] },
  { code: "RULE-REV-003", category: "revision_control", title: "Design changes require rationale", severity: "warning", blocking: "none", stages: REVIEW_UP, rationale: "Changes need a why.", fixes: ["Add rationale to changes."] },
  { code: "RULE-REV-004", category: "revision_control", title: "Pin/component/connector changes require impacted tests", severity: "warning", blocking: "bringup", stages: PCB_UP, rationale: "Interface changes ripple into tests.", fixes: ["List impacted tests for pin/component/connector changes."] },
  // bring-up / pilot
  { code: "RULE-BU-001", category: "debug_test", title: "Bring-up checklist required before PCB arrival", severity: "warning", blocking: "bringup", stages: PCB_UP, rationale: "A ready checklist speeds bring-up.", fixes: ["Prepare the bring-up checklist."] },
  { code: "RULE-BU-002", category: "pilot_readiness", title: "Device registry required before pilot units", severity: "warning", blocking: "pilot", stages: GREENHOUSE_UP, rationale: "Traceability needs a device registry.", fixes: ["Create the device registry."] },
  { code: "RULE-PILOT-001", category: "pilot_readiness", title: "Pilot pack cannot be go with unresolved stop gates", severity: "critical", blocking: "pilot", stages: PILOT, rationale: "Stop gates block a pilot batch.", fixes: ["Resolve the pilot stop gates."] },
  { code: "RULE-PILOT-002", category: "pilot_readiness", title: "Pilot QA must include power, flashing, sensors, Wi-Fi, telemetry, enclosure, label", severity: "warning", blocking: "pilot", stages: PILOT, rationale: "QA must cover the whole unit.", fixes: ["Add the missing pilot QA steps."] },
  // compliance awareness
  { code: "RULE-COMP-001", category: "compliance_awareness", title: "Wi-Fi/BLE hardware requires radio compliance awareness item", severity: "error", blocking: "pilot", stages: REVIEW_UP, rationale: "Radio needs an awareness item (not a claim).", fixes: ["Open the RED/radio compliance awareness area."] },
  { code: "RULE-COMP-002", category: "compliance_awareness", title: "IP rating claims require test evidence", severity: "warning", blocking: "pilot", stages: GREENHOUSE_UP, rationale: "Untested IP claims are false claims.", fixes: ["Limit to 'splash-resistant' until an ingress test exists."] },
  { code: "RULE-COMP-003", category: "compliance_awareness", title: "Battery charger triggers battery compliance warning", severity: "warning", blocking: "none", stages: CONCEPT_UP, rationale: "Batteries change the compliance profile.", fixes: ["Open the battery compliance area if a charger is added."] },
  { code: "RULE-COMP-004", category: "compliance_awareness", title: "User/pilot warning notes required before pilot", severity: "warning", blocking: "pilot", stages: PILOT, rationale: "Conservative warnings reduce misuse.", fixes: ["Draft conservative pilot user warning notes."] },
];

export function buildDefaultBloomiiRules(): DesignRule[] {
  return ROWS.map((r) => ({
    id: r.code,
    ruleCode: r.code,
    title: r.title,
    description: r.title,
    category: r.category,
    appliesToStages: r.stages,
    defaultSeverity: r.severity,
    blockingStage: r.blocking,
    enabledByDefault: true,
    evaluatorKey: r.code,
    rationale: r.rationale,
    suggestedFixes: r.fixes,
    relatedRequirementCodes: r.reqs ?? [],
    tags: [r.category],
  }));
}
