import type { Project } from "@/types/schema";
import type { TestCase, TestCategory, TestPhase, TestPlan, TestPriority } from "./testTypes";
import { computeCoverageMatrix } from "./testCoverageEngine";

/**
 * Default Bloomii prototype test plan. Five phases from module prototype to
 * pilot pre-readiness. Candidate content — adapt to the real build + season.
 */

interface CaseOpts {
  priority?: TestPriority;
  relatedBlocks?: string[];
  relatedRisks?: string[];
  setup?: string;
  equipment?: string[];
  steps?: string[];
  dataToRecord?: string[];
  passCriteria?: string;
  failCriteria?: string;
  expectedDuration?: string;
  notes?: string;
}

function tc(phase: string, id: string, title: string, category: TestCategory, purpose: string, opts: CaseOpts = {}): TestCase {
  return {
    id,
    title,
    category,
    phase,
    priority: opts.priority ?? "must",
    relatedBlocks: opts.relatedBlocks ?? [],
    relatedRisks: opts.relatedRisks ?? [],
    purpose,
    setup: opts.setup ?? "",
    equipment: opts.equipment ?? [],
    steps: opts.steps ?? [],
    dataToRecord: opts.dataToRecord ?? [],
    passCriteria: opts.passCriteria ?? "Behaves as expected; result recorded.",
    failCriteria: opts.failCriteria ?? "Unexpected behaviour or no result.",
    expectedDuration: opts.expectedDuration ?? "15–30 min",
    owner: "Founder",
    status: "not_started",
    notes: opts.notes ?? "",
  };
}

function phases(): TestPhase[] {
  return [
    { id: "phase_module", name: "Module Prototype Tests", purpose: "Validate off-the-shelf modules before a custom PCB.", stage: "module_prototype", order: 1, entryCriteria: ["Dev board + off-the-shelf sensors on hand", "Serial monitor available"], exitCriteria: ["Core sensors + Wi-Fi + telemetry proven on modules", "Module-level issues understood"], testCaseIds: [] },
    { id: "phase_pcb", name: "PCB Rev 0.1 Bring-up", purpose: "Bring up the first custom PCB safely.", stage: "pcb_bringup", order: 2, entryCriteria: ["PCB Rev 0.1 assembled", "Phase 1 passed"], exitCriteria: ["Board boots, sensors read, telemetry sends", "No shorts / power issues"], testCaseIds: [] },
    { id: "phase_enclosure", name: "Enclosure & Sensor Bias Tests", purpose: "Check the enclosure does not bias sensors or trap water.", stage: "enclosure_test", order: 3, entryCriteria: ["Enclosure prototype available", "Board works bare"], exitCriteria: ["No major temp/RH bias", "Splash/condensation paths understood"], testCaseIds: [] },
    { id: "phase_greenhouse", name: "Greenhouse Environmental Tests", purpose: "Validate behaviour in a real greenhouse.", stage: "greenhouse_test", order: 4, entryCriteria: ["Enclosed device runs on bench", "Greenhouse location available"], exitCriteria: ["7-day run stable", "Environmental behaviour + offline handling understood"], testCaseIds: [] },
    { id: "phase_pilot", name: "Pilot Pre-Readiness Tests", purpose: "Confirm the device + process are ready for a small pilot.", stage: "pilot_precheck", order: 5, entryCriteria: ["Greenhouse test passed"], exitCriteria: ["Pilot readiness criteria met", "Known limitations documented"], testCaseIds: [] },
  ];
}

function cases(): TestCase[] {
  const P1 = "phase_module", P2 = "phase_pcb", P3 = "phase_enclosure", P4 = "phase_greenhouse", P5 = "phase_pilot";
  return [
    // ---------- Phase 1: Module Prototype ----------
    tc(P1, "tc_m_boot", "ESP32 boot and serial log", "firmware_bringup", "Confirm the ESP32 boots and logs over serial.", { relatedBlocks: ["esp32"], steps: ["Flash the firmware skeleton", "Open serial at 115200", "Reset and watch boot log"], dataToRecord: ["Boot log", "Reset behaviour"], passCriteria: "Consistent boot log at 115200.", failCriteria: "No log / random resets." }),
    tc(P1, "tc_m_i2c", "I2C scanner detects sensors", "sensor_temp_humidity", "Confirm temp/RH + light sensors respond on I2C.", { relatedBlocks: ["temp_humidity", "light_sensor", "i2c_pullups"], steps: ["Run an I2C scanner sketch", "Note detected addresses"], dataToRecord: ["Detected I2C addresses"], passCriteria: "Both sensor addresses appear.", failCriteria: "Missing address(es)." }),
    tc(P1, "tc_m_temp_ref", "Temp/RH reference comparison", "sensor_temp_humidity", "Compare readings to a reference instrument.", { relatedBlocks: ["temp_humidity"], relatedRisks: ["risk_temp_bias"], equipment: ["reference thermometer", "reference hygrometer"], steps: ["Place sensor next to reference", "Record 10 readings over 30 min"], dataToRecord: ["Sensor vs reference temp", "Sensor vs reference RH"], passCriteria: "Within a sensible tolerance of the reference.", failCriteria: "Large/unstable deviation.", expectedDuration: "30–45 min" }),
    tc(P1, "tc_m_soil_drywet", "Soil probe dry/wet category test", "sensor_soil", "Confirm dry vs wet states are distinguishable.", { relatedBlocks: ["soil_connector", "soil_protection"], relatedRisks: ["risk_soil_var"], equipment: ["soil samples: dry, moist, wet"], steps: ["Read probe in dry soil", "Read in moist soil", "Read in wet soil"], dataToRecord: ["Raw value per state"], passCriteria: "Raw values clearly separate dry/moist/wet.", failCriteria: "Overlapping/indistinguishable values." }),
    tc(P1, "tc_m_soil_type", "Soil type variation test", "sensor_soil", "Understand how soil type shifts readings.", { relatedBlocks: ["soil_connector"], relatedRisks: ["risk_soil_var"], priority: "should", steps: ["Repeat dry/wet reads in 2–3 soil types"], dataToRecord: ["Raw values per soil type"], passCriteria: "Category thresholds hold or variation documented.", failCriteria: "Unusable variation." }),
    tc(P1, "tc_m_light", "Light shade/bright/direct-sun test", "sensor_light", "Check light response + saturation.", { relatedBlocks: ["light_sensor"], priority: "should", steps: ["Read in shade, bright, direct sun"], dataToRecord: ["Raw values per condition"], passCriteria: "Distinguishes shade/bright; saturation noted.", failCriteria: "Always saturated / no response." }),
    tc(P1, "tc_m_rssi", "Wi-Fi RSSI near house and greenhouse", "connectivity_wifi", "Check Wi-Fi signal at the intended location.", { relatedBlocks: ["esp32"], relatedRisks: ["risk_wifi"], equipment: ["Wi-Fi signal app or device RSSI logs"], steps: ["Log RSSI near the router", "Log RSSI at the greenhouse spot"], dataToRecord: ["RSSI per location"], passCriteria: "Usable RSSI at the greenhouse (or gap understood).", failCriteria: "No usable signal + no plan." }),
    tc(P1, "tc_m_telemetry", "Telemetry JSON serial output", "telemetry_backend", "Confirm the telemetry payload is well-formed.", { steps: ["Trigger a telemetry cycle", "Copy the JSON from serial", "Validate against the contract"], dataToRecord: ["Example payload"], passCriteria: "Valid JSON with all required fields.", failCriteria: "Malformed / missing fields." }),
    tc(P1, "tc_m_24h", "24-hour module continuous run", "continuous_run", "Check module stability over a day.", { relatedRisks: ["risk_wifi"], priority: "should", steps: ["Run the module for 24h logging telemetry"], dataToRecord: ["Crash/restart events", "Gaps in telemetry"], passCriteria: "No unexplained crashes in 24h.", failCriteria: "Repeated crashes/hangs.", expectedDuration: "24 h" }),

    // ---------- Phase 2: PCB Rev 0.1 Bring-up ----------
    tc(P2, "tc_p_visual", "Visual inspection", "visual_inspection", "Catch assembly defects before power.", { steps: ["Inspect for solder bridges, tombstones, wrong parts"], dataToRecord: ["Defects found"], passCriteria: "No shorts/defects, or reworked.", failCriteria: "Uncorrected defects." }),
    tc(P2, "tc_p_short", "Short check 5V/3.3V/GND", "power", "Confirm no rail-to-rail shorts before power.", { relatedBlocks: ["usb_power", "regulator"], equipment: ["multimeter"], steps: ["Measure resistance 5V–GND, 3V3–GND, 5V–3V3"], dataToRecord: ["Resistance per pair"], passCriteria: "No dead shorts.", failCriteria: "Short detected." }),
    tc(P2, "tc_p_usb5v", "USB-C 5V verification", "power", "Confirm 5V input is present.", { relatedBlocks: ["usb_power", "usb_protection"], equipment: ["multimeter", "USB power supply"], steps: ["Apply USB power", "Measure VBUS"], dataToRecord: ["VBUS voltage"], passCriteria: "~5V present.", failCriteria: "No/low VBUS." }),
    tc(P2, "tc_p_3v3", "3.3V rail verification", "power", "Confirm the regulator output is stable.", { relatedBlocks: ["regulator"], relatedRisks: ["risk_reg"], equipment: ["multimeter"], steps: ["Measure 3V3 at idle", "Measure during Wi-Fi TX"], dataToRecord: ["3V3 idle + under load"], passCriteria: "Stable 3.3V under Wi-Fi bursts.", failCriteria: "Droop/brownout." }),
    tc(P2, "tc_p_flash", "ESP32 programming test", "firmware_bringup", "Confirm the board can be flashed.", { relatedBlocks: ["esp32", "debug_header"], steps: ["Connect programmer", "Flash firmware"], dataToRecord: ["Flash result"], passCriteria: "Flashes reliably.", failCriteria: "Flash fails." }),
    tc(P2, "tc_p_boot", "Serial boot log", "firmware_bringup", "Confirm boot log on the PCB.", { relatedBlocks: ["esp32", "debug_header"], steps: ["Open serial", "Reset"], dataToRecord: ["Boot log"], passCriteria: "Clean boot log.", failCriteria: "No/garbled log." }),
    tc(P2, "tc_p_i2c", "I2C bus test", "sensor_temp_humidity", "Confirm I2C works on the PCB.", { relatedBlocks: ["i2c_pullups", "temp_humidity", "light_sensor"], steps: ["Run I2C scan"], dataToRecord: ["Detected addresses"], passCriteria: "Sensors detected.", failCriteria: "Missing devices." }),
    tc(P2, "tc_p_temp", "Temp/RH read test", "sensor_temp_humidity", "Confirm the temp/RH sensor reads on the PCB.", { relatedBlocks: ["temp_humidity"], steps: ["Read the sensor", "Sanity-check the value"], dataToRecord: ["Reading"], passCriteria: "Plausible value.", failCriteria: "No/implausible read." }),
    tc(P2, "tc_p_light", "Light read test", "sensor_light", "Confirm the light sensor reads on the PCB.", { relatedBlocks: ["light_sensor"], priority: "should", steps: ["Read the sensor in two light levels"], dataToRecord: ["Readings"], passCriteria: "Responds to light change.", failCriteria: "No response." }),
    tc(P2, "tc_p_soil_open", "Soil ADC disconnected/open test", "sensor_soil", "Confirm open-probe detection.", { relatedBlocks: ["soil_protection", "esp32"], relatedRisks: ["risk_adc2"], steps: ["Read soil ADC with probe disconnected"], dataToRecord: ["Raw value (open)"], passCriteria: "Reads an extreme/rail value flagged implausible.", failCriteria: "Ambiguous mid value." }),
    tc(P2, "tc_p_soil_probe", "Soil probe connected dry/wet test", "sensor_soil", "Confirm the analog chain works end-to-end.", { relatedBlocks: ["soil_connector", "soil_protection"], steps: ["Connect probe", "Read dry then wet"], dataToRecord: ["Raw dry + wet"], passCriteria: "Dry/wet distinguishable through the filter.", failCriteria: "No/limited separation." }),
    tc(P2, "tc_p_led", "LED state test", "button_led", "Confirm the status LED reflects states.", { relatedBlocks: ["status_led"], priority: "should", steps: ["Cycle booting/connecting/online/error"], dataToRecord: ["LED behaviour"], passCriteria: "LED matches states.", failCriteria: "No/incorrect LED." }),
    tc(P2, "tc_p_button", "Button input test", "button_led", "Confirm the button is read correctly.", { relatedBlocks: ["button"], priority: "should", steps: ["Press short + long", "Observe firmware response"], dataToRecord: ["Button events"], passCriteria: "Presses detected reliably.", failCriteria: "Missed/false presses." }),
    tc(P2, "tc_p_wifi", "Wi-Fi connect/reconnect test", "connectivity_wifi", "Confirm connect + recovery.", { relatedBlocks: ["esp32"], relatedRisks: ["risk_wifi"], steps: ["Connect", "Drop AP", "Confirm reconnect"], dataToRecord: ["Connect time", "Reconnect behaviour"], passCriteria: "Connects + reconnects (or failure understood).", failCriteria: "No reconnect." }),
    tc(P2, "tc_p_telemetry", "Telemetry send/mock test", "telemetry_backend", "Confirm telemetry emits from the PCB.", { steps: ["Trigger telemetry", "Check serial/backend"], dataToRecord: ["Payload"], passCriteria: "Valid payload emitted.", failCriteria: "No/invalid payload." }),
    tc(P2, "tc_p_testpoints", "Test point accessibility check", "debug_testpoints", "Confirm test points are usable.", { relatedBlocks: ["test_points"], priority: "should", steps: ["Probe each test point"], dataToRecord: ["Accessible TPs"], passCriteria: "Key signals probeable.", failCriteria: "Inaccessible TPs." }),

    // ---------- Phase 3: Enclosure & Sensor Bias ----------
    tc(P3, "tc_e_temp_bias", "Temp/RH inside enclosure vs reference", "enclosure_environment", "Measure enclosure-induced bias.", { relatedBlocks: ["temp_humidity", "enclosure_notes"], relatedRisks: ["risk_temp_bias", "risk_airflow"], equipment: ["reference thermometer", "reference hygrometer"], steps: ["Enclose device", "Compare to reference over 1h"], dataToRecord: ["Bias vs reference"], passCriteria: "No major bias.", failCriteria: "Large bias.", expectedDuration: "1–2 h" }),
    tc(P3, "tc_e_airflow", "Enclosure airflow test", "enclosure_environment", "Confirm the sensor sees moving air.", { relatedBlocks: ["sensor_zone_note"], relatedRisks: ["risk_airflow"], steps: ["Compare vented vs sealed response to a breath/warm hand"], dataToRecord: ["Response time"], passCriteria: "Responds reasonably quickly.", failCriteria: "Sluggish/trapped air." }),
    tc(P3, "tc_e_sun_false", "Direct sun false-high test", "sunlight_heat", "Check for sun-driven false-high temperature.", { relatedBlocks: ["temp_humidity"], relatedRisks: ["risk_temp_bias"], steps: ["Place in direct sun vs shade", "Compare to reference"], dataToRecord: ["Temp in sun vs shade"], passCriteria: "Bias acceptable or shielding planned.", failCriteria: "Severe false-high." }),
    tc(P3, "tc_e_light_window", "Light sensor window exposure test", "sensor_light", "Confirm the optical path works through the enclosure.", { relatedBlocks: ["light_sensor"], priority: "should", steps: ["Compare readings with/without the window"], dataToRecord: ["Readings"], passCriteria: "Window doesn't kill sensitivity.", failCriteria: "Blocked/blinded sensor." }),
    tc(P3, "tc_e_splash", "Splash-risk inspection", "condensation_humidity", "Find splash entry paths.", { equipment: ["water spray bottle for controlled splash proximity test, not direct soaking"], steps: ["Spray near openings from a distance", "Inspect ingress"], dataToRecord: ["Ingress observations"], passCriteria: "No water reaches electronics.", failCriteria: "Water ingress.", notes: "Do not soak or submerge; low-voltage only." }),
    tc(P3, "tc_e_condensation", "Condensation path inspection", "condensation_humidity", "Understand where condensation forms/drains.", { relatedRisks: ["risk_humidity"], steps: ["Cool then warm the device", "Inspect condensation"], dataToRecord: ["Condensation locations"], passCriteria: "No pooling on sensitive parts.", failCriteria: "Pooling on electronics/sensor." }),
    tc(P3, "tc_e_strain", "Cable strain relief check", "enclosure_environment", "Confirm the soil cable entry is robust.", { relatedBlocks: ["soil_connector"], relatedRisks: ["risk_probe_conn"], steps: ["Tug the cable gently repeatedly"], dataToRecord: ["Movement at entry"], passCriteria: "No strain on the connector.", failCriteria: "Cable stresses the joint." }),
    tc(P3, "tc_e_usb_water", "USB port water ingress review", "enclosure_environment", "Confirm the USB opening sheds water.", { relatedBlocks: ["usb_power"], priority: "should", steps: ["Inspect the USB opening orientation + shielding"], dataToRecord: ["Observations"], passCriteria: "Opening does not channel water in.", failCriteria: "Water path to electronics." }),
    tc(P3, "tc_e_button_access", "Button accessibility check", "button_led", "Confirm the button is usable when enclosed.", { relatedBlocks: ["button"], priority: "should", steps: ["Press the button through the enclosure"], dataToRecord: ["Usability"], passCriteria: "Usable but not accidental.", failCriteria: "Inaccessible/too easy." }),
    tc(P3, "tc_e_debug_access", "Debug access after assembly", "debug_testpoints", "Confirm bring-up access survives assembly.", { relatedBlocks: ["debug_header"], steps: ["Assemble enclosure", "Attempt reflash/serial"], dataToRecord: ["Access result"], passCriteria: "Debug still possible.", failCriteria: "No access after assembly." }),

    // ---------- Phase 4: Greenhouse Environmental ----------
    tc(P4, "tc_g_7day", "7-day greenhouse continuous run", "continuous_run", "Prove multi-day stability in situ.", { relatedRisks: ["risk_wifi", "risk_humidity"], steps: ["Install in the greenhouse", "Log telemetry for 7 days"], dataToRecord: ["Crashes", "Telemetry gaps"], passCriteria: "No unexplained crash in 7 days.", failCriteria: "Repeated crashes.", expectedDuration: "7 days" }),
    tc(P4, "tc_g_humidity", "Overnight humidity recovery", "condensation_humidity", "Confirm RH recovers after a humid night.", { relatedBlocks: ["temp_humidity"], relatedRisks: ["risk_humidity"], steps: ["Log RH across a humid night + morning"], dataToRecord: ["RH curve"], passCriteria: "Sensor recovers, no damage.", failCriteria: "Stuck/failed sensor.", expectedDuration: "overnight" }),
    tc(P4, "tc_g_condensation", "Condensation exposure observation", "condensation_humidity", "Observe real condensation behaviour.", { relatedRisks: ["risk_humidity"], priority: "should", steps: ["Inspect device after cold nights"], dataToRecord: ["Condensation + effects"], passCriteria: "No malfunction.", failCriteria: "Condensation-driven faults." }),
    tc(P4, "tc_g_hotday", "Hot sunny day temperature trend", "sunlight_heat", "Check hot-day behaviour + bias.", { relatedBlocks: ["temp_humidity"], relatedRisks: ["risk_temp_bias"], steps: ["Log temp across a hot sunny day vs reference"], dataToRecord: ["Temp trend + bias"], passCriteria: "Trend sensible; bias acceptable.", failCriteria: "False alerts from bias.", expectedDuration: "1 day" }),
    tc(P4, "tc_g_coldnight", "Cold night temperature trend", "sunlight_heat", "Check cold-end behaviour (if season permits).", { priority: "could", steps: ["Log temp overnight in cold conditions"], dataToRecord: ["Temp trend"], passCriteria: "Reads sensibly at the cold end.", failCriteria: "Dropouts/implausible.", notes: "Only if the season allows." }),
    tc(P4, "tc_g_soil_dry", "Soil drying over several days", "sensor_soil", "Confirm the drying trend is visible.", { relatedBlocks: ["soil_connector"], relatedRisks: ["risk_soil_var"], steps: ["Water then log soil for several days"], dataToRecord: ["Soil trend"], passCriteria: "Clear drying trend.", failCriteria: "Noise swamps the trend.", expectedDuration: "3–5 days" }),
    tc(P4, "tc_g_watering", "Watering response detection", "sensor_soil", "Confirm watering shows up quickly.", { relatedBlocks: ["soil_connector"], steps: ["Water the pot", "Observe soil reading change"], dataToRecord: ["Pre/post values"], passCriteria: "Clear response to watering.", failCriteria: "No detectable change." }),
    tc(P4, "tc_g_light_curve", "Light daily curve", "sensor_light", "Confirm a sensible daily light curve.", { relatedBlocks: ["light_sensor"], priority: "should", steps: ["Log light across a full day"], dataToRecord: ["Daily curve"], passCriteria: "Curve tracks day/night.", failCriteria: "Flat/saturated all day.", expectedDuration: "1 day" }),
    tc(P4, "tc_g_rssi", "Wi-Fi RSSI and offline events", "connectivity_wifi", "Characterise connectivity in situ.", { relatedRisks: ["risk_wifi"], steps: ["Log RSSI + offline events over the run"], dataToRecord: ["RSSI trend", "Offline events"], passCriteria: "Connectivity understood + acceptable.", failCriteria: "Frequent unexplained drops." }),
    tc(P4, "tc_g_freshness", "Telemetry freshness states", "telemetry_backend", "Confirm freshness transitions work.", { steps: ["Force a gap", "Confirm fresh→delayed→stale→offline"], dataToRecord: ["State transitions"], passCriteria: "States transition correctly.", failCriteria: "Stale shown as current." }),
    tc(P4, "tc_g_restart", "Device restart recovery", "continuous_run", "Confirm clean recovery after restart.", { steps: ["Restart the device", "Confirm it rejoins + resumes telemetry"], dataToRecord: ["Recovery time"], passCriteria: "Recovers automatically.", failCriteria: "Requires manual intervention." }),
    tc(P4, "tc_g_power_recovery", "Power interruption recovery", "power", "Confirm recovery after power loss.", { relatedBlocks: ["usb_power"], steps: ["Cut then restore USB power", "Confirm auto-recovery"], dataToRecord: ["Recovery behaviour"], passCriteria: "Boots + resumes on power return.", failCriteria: "Stuck after power loss." }),

    // ---------- Phase 5: Pilot Pre-Readiness ----------
    tc(P5, "tc_r_14day", "14-day stability run", "continuous_run", "Longer stability soak before a pilot.", { steps: ["Run enclosed device for 14 days"], dataToRecord: ["Crashes", "Drift"], passCriteria: "Stable over 14 days.", failCriteria: "Instability/drift.", expectedDuration: "14 days" }),
    tc(P5, "tc_r_setup", "Setup instruction dry run", "user_installation", "Validate the setup instructions.", { steps: ["Follow the written setup as a new user"], dataToRecord: ["Confusing steps"], passCriteria: "Setup completes from instructions.", failCriteria: "Blocking gaps." }),
    tc(P5, "tc_r_install20", "Install under 20 minutes", "user_installation", "Confirm a realistic install time.", { steps: ["Time a full install"], dataToRecord: ["Install time"], passCriteria: "≤ 20 minutes.", failCriteria: "Too slow/complex." }),
    tc(P5, "tc_r_label", "Label/QR/device identity check", "pilot_readiness", "Confirm device identity + QR works.", { steps: ["Scan the QR", "Confirm it maps to the device"], dataToRecord: ["QR result"], passCriteria: "Identity resolves correctly.", failCriteria: "Wrong/missing identity." }),
    tc(P5, "tc_r_support", "Support troubleshooting script", "pilot_readiness", "Confirm a support script exists + works.", { priority: "should", steps: ["Walk the top failure modes with the script"], dataToRecord: ["Gaps in the script"], passCriteria: "Script covers common issues.", failCriteria: "No/weak support path." }),
    tc(P5, "tc_r_probe_swap", "Spare probe replacement test", "sensor_soil", "Confirm a probe can be swapped in the field.", { relatedBlocks: ["soil_connector"], relatedRisks: ["risk_probe_conn"], priority: "should", steps: ["Swap the soil probe", "Confirm readings resume"], dataToRecord: ["Swap result"], passCriteria: "Swap is simple + works.", failCriteria: "Hard/breaks the connector." }),
    tc(P5, "tc_r_packaging", "Packaging contents check", "pilot_readiness", "Confirm the box has everything.", { priority: "should", steps: ["Check the packing list vs contents"], dataToRecord: ["Missing items"], passCriteria: "Complete package.", failCriteria: "Missing items." }),
    tc(P5, "tc_r_fw_version", "Firmware version tracking", "pilot_readiness", "Confirm firmware version is tracked per device.", { steps: ["Confirm firmware_version in telemetry + registry"], dataToRecord: ["Version tracking"], passCriteria: "Version tracked per device.", failCriteria: "Untracked firmware." }),
    tc(P5, "tc_r_registry", "Device registry tracking", "pilot_readiness", "Confirm devices are registered + associated.", { steps: ["Register a device", "Confirm user/greenhouse association"], dataToRecord: ["Registry state"], passCriteria: "Device tracked + associated.", failCriteria: "No registry." }),
    tc(P5, "tc_r_safety", "Pilot safety/limitations review", "pilot_readiness", "Document limitations + safety for the pilot.", { steps: ["Write the known-limitations + safety note"], dataToRecord: ["Limitations doc"], passCriteria: "Limitations + safety documented.", failCriteria: "Undocumented risks." }),
  ];
}

const REQUIRED_EQUIPMENT = [
  "USB power supply",
  "USB cable",
  "Multimeter",
  "Reference thermometer",
  "Reference hygrometer",
  "Simple lux reference (if available)",
  "Soil samples: dry, moist, wet",
  "Water spray bottle (controlled splash proximity test, not direct soaking)",
  "Greenhouse location",
  "Wi-Fi signal app or device RSSI logs",
  "Laptop with serial monitor",
  "Notebook / test log sheet",
  "Optional: thermal camera",
  "Optional: enclosure mockup",
  "Optional: humidity chamber / plastic box for controlled high humidity",
];

const PASS_FAIL_CRITERIA = [
  "3.3V rail stable under Wi-Fi bursts",
  "ESP32 boots consistently",
  "Firmware can be flashed",
  "All required sensors report plausible readings",
  "Soil dry/wet categories distinguishable",
  "Wi-Fi reconnect works or failure is understood",
  "Telemetry payloads valid",
  "Device runs 7 days without unexplained crash",
  "Enclosure does not create major temp/RH bias",
  "Soil connector/cable survives normal handling",
  "Debug access remains possible",
  "No critical safety concerns",
  "Known limitations documented",
];

const OBJECTIVES = [
  "Validate off-the-shelf modules before committing to a custom PCB.",
  "Safely bring up PCB Rev 0.1.",
  "Confirm the enclosure does not bias sensors or trap water.",
  "Validate real greenhouse behaviour + offline handling.",
  "Confirm the device + process are ready for a small pilot.",
];

/** Build the default Bloomii prototype test plan for a project. */
export function buildDefaultTestPlan(project: Project): TestPlan {
  const testPhases = phases();
  const testCases = cases();
  // Link cases to phases.
  for (const phase of testPhases) {
    phase.testCaseIds = testCases.filter((c) => c.phase === phase.id).map((c) => c.id);
  }
  const plan: TestPlan = {
    id: "bloomii-test-plan-v1",
    projectId: project.id,
    revision: project.revision,
    testObjectives: OBJECTIVES,
    testPhases,
    testCases,
    requiredEquipment: REQUIRED_EQUIPMENT,
    passFailCriteria: PASS_FAIL_CRITERIA,
    coverageMatrix: { rows: [], columns: [] },
    openIssues: [],
    pilotReadinessCriteria: PASS_FAIL_CRITERIA,
    notes: "",
  };
  plan.coverageMatrix = computeCoverageMatrix(plan);
  return plan;
}
