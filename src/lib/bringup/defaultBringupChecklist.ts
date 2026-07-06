import type {
  BringupChecklistItem,
  ChecklistCategory,
  ChecklistPriority,
  PrototypeDevice,
} from "./bringupTypes";

/**
 * Default Bloomii bench bring-up checklist (BU-001 … BU-072) plus a seed batch
 * of 5 planned bench devices. Deterministic literal ids; key items pre-linked
 * to real test-case / FMEA / requirement ids.
 */

const NOW = "2026-07-04T00:00:00.000Z";

type ItemInput = {
  code: string;
  title: string;
  category: ChecklistCategory;
  priority?: ChecklistPriority;
  instructions?: string;
  expectedResult?: string;
  measurementFields?: string[];
  passCriteria?: string;
  failCriteria?: string;
  requirements?: string[];
  fmea?: string[];
  tests?: string[];
};

function item(input: ItemInput): BringupChecklistItem {
  return {
    id: input.code.toLowerCase().replace(/[^a-z0-9]+/g, "_"),
    code: input.code,
    title: input.title,
    category: input.category,
    priority: input.priority ?? "must",
    instructions: input.instructions ?? "",
    expectedResult: input.expectedResult ?? "",
    measurementFields: input.measurementFields ?? [],
    passCriteria: input.passCriteria ?? "",
    failCriteria: input.failCriteria ?? "",
    linkedRequirementIds: input.requirements ?? [],
    linkedFmeaItemIds: input.fmea ?? [],
    linkedTestCaseIds: input.tests ?? [],
  };
}

export function buildDefaultBringupChecklist(): BringupChecklistItem[] {
  return [
    // Visual / power
    item({ code: "BU-001", title: "Visual inspection", category: "visual_inspection", instructions: "Inspect for solder bridges, tombstones, wrong/missing parts.", expectedResult: "No shorts or obvious defects.", passCriteria: "No uncorrected defects.", failCriteria: "Shorts / missing parts.", tests: ["tc_p_visual"] }),
    item({ code: "BU-002", title: "Check for shorts between 5V, 3.3V and GND", category: "power", instructions: "Measure resistance 5V–GND, 3V3–GND, 5V–3V3 before power.", expectedResult: "No dead shorts.", measurementFields: ["r_5v_gnd_ohm", "r_3v3_gnd_ohm"], passCriteria: "No rail-to-rail short.", failCriteria: "Short detected.", tests: ["tc_p_short"] }),
    item({ code: "BU-003", title: "Apply USB power", category: "power", instructions: "Apply USB-C power from a known-good supply.", expectedResult: "Board powers without smoke/heat.", tests: ["tc_p_usb5v"] }),
    item({ code: "BU-004", title: "Verify USB 5V test point", category: "power", instructions: "Measure VBUS at TP_5V.", expectedResult: "~5V present.", measurementFields: ["vbus_v"], passCriteria: "~5V.", failCriteria: "No/low VBUS." }),
    item({ code: "BU-005", title: "Verify 3.3V test point", category: "power", instructions: "Measure the 3V3 rail at TP_3V3, idle and under Wi-Fi load.", expectedResult: "Stable 3.3V.", measurementFields: ["v3v3_idle_v", "v3v3_load_v"], passCriteria: "Stable 3.3V under load.", failCriteria: "Droop/brownout.", requirements: ["req_pwr_002"], fmea: ["fmea_pwr_001"], tests: ["tc_p_3v3"] }),
    item({ code: "BU-006", title: "Check regulator temperature after power-on", category: "power", priority: "should", instructions: "Feel/measure the regulator after several minutes.", expectedResult: "Not excessively hot.", measurementFields: ["reg_temp_c"], fmea: ["fmea_pwr_001"] }),

    // Flashing / boot
    item({ code: "BU-010", title: "Connect serial / debug", category: "debug", instructions: "Connect the UART/programmer to the debug header.", expectedResult: "Serial link established.", tests: ["tc_e_debug_access"] }),
    item({ code: "BU-011", title: "Flash firmware", category: "flashing", instructions: "Flash the Bloomii firmware skeleton.", expectedResult: "Flashes reliably.", passCriteria: "Flash completes.", failCriteria: "Flash fails.", tests: ["tc_p_flash"] }),
    item({ code: "BU-012", title: "Confirm serial boot log", category: "boot", instructions: "Open serial at 115200 and reset.", expectedResult: "Clean boot log.", passCriteria: "Consistent boot log.", failCriteria: "No/garbled log.", tests: ["tc_p_boot"] }),
    item({ code: "BU-013", title: "Confirm firmware version", category: "boot", instructions: "Confirm the firmware version in the boot log/telemetry.", expectedResult: "Expected version reported.", measurementFields: ["firmware_version"], requirements: ["req_fw_003"] }),
    item({ code: "BU-014", title: "Confirm device ID", category: "label_registry", instructions: "Confirm the device id in the boot log/telemetry.", expectedResult: "Stable device id reported.", measurementFields: ["device_id"], requirements: ["req_fw_003"] }),

    // I2C / sensors
    item({ code: "BU-020", title: "Run I2C scan", category: "i2c", instructions: "Run an I2C scanner.", expectedResult: "Expected sensor addresses appear.", measurementFields: ["i2c_addresses"], tests: ["tc_p_i2c"] }),
    item({ code: "BU-021", title: "Temp/RH sensor detected", category: "temp_humidity", instructions: "Confirm the temp/RH sensor is on the bus.", expectedResult: "Sensor address present.", tests: ["tc_p_i2c"] }),
    item({ code: "BU-022", title: "Temp/RH reading plausible", category: "temp_humidity", instructions: "Read temp + RH and sanity-check.", expectedResult: "Plausible values.", measurementFields: ["temp_c", "rh_percent"], passCriteria: "Plausible.", failCriteria: "No/implausible read.", requirements: ["req_th_001", "req_th_002"], fmea: ["fmea_th_001"], tests: ["tc_p_temp"] }),
    item({ code: "BU-023", title: "Light sensor detected if included", category: "light", priority: "should", instructions: "Confirm the light sensor is on the bus (if fitted).", expectedResult: "Address present or documented as deferred.", tests: ["tc_p_light"] }),
    item({ code: "BU-024", title: "Light reading plausible", category: "light", priority: "should", instructions: "Read light in two levels.", expectedResult: "Responds to light change.", measurementFields: ["light_raw"], tests: ["tc_p_light"] }),

    // Soil
    item({ code: "BU-030", title: "Soil ADC open/disconnected reading", category: "soil_adc", instructions: "Read the soil ADC with the probe disconnected.", expectedResult: "Extreme/rail value flagged implausible.", measurementFields: ["soil_open_raw"], fmea: ["fmea_soil_003"], tests: ["tc_p_soil_open"] }),
    item({ code: "BU-031", title: "Soil probe connected", category: "soil_adc", instructions: "Connect the soil probe.", expectedResult: "Reads a plausible mid value.", tests: ["tc_p_soil_probe"] }),
    item({ code: "BU-032", title: "Soil dry reading", category: "soil_adc", instructions: "Read the probe in dry soil.", expectedResult: "Dry-range value.", measurementFields: ["soil_dry_raw"], tests: ["tc_m_soil_drywet"] }),
    item({ code: "BU-033", title: "Soil wet reading", category: "soil_adc", instructions: "Read the probe in wet soil.", expectedResult: "Wet-range value, distinct from dry.", measurementFields: ["soil_wet_raw"], tests: ["tc_m_soil_drywet"] }),
    item({ code: "BU-034", title: "Soil category changes as expected", category: "soil_adc", instructions: "Confirm the category transitions dry→moist→wet.", expectedResult: "Category tracks moisture.", passCriteria: "Distinct categories.", failCriteria: "No/incorrect category change." }),
    item({ code: "BU-035", title: "Probe missing/implausible detection if implemented", category: "soil_adc", priority: "should", instructions: "Confirm firmware flags a missing/implausible probe.", expectedResult: "disconnected/unknown flag emitted.", fmea: ["fmea_soil_003"] }),

    // UI / debug
    item({ code: "BU-040", title: "Status LED states", category: "led_button", instructions: "Cycle booting/connecting/online/error.", expectedResult: "LED matches states.", tests: ["tc_p_led"] }),
    item({ code: "BU-041", title: "Pair/reset button detected", category: "led_button", instructions: "Press short + long.", expectedResult: "Presses detected.", tests: ["tc_p_button"] }),
    item({ code: "BU-042", title: "EN/BOOT/debug access verified", category: "debug", instructions: "Confirm EN/BOOT + reflash work.", expectedResult: "Debug access works.", tests: ["tc_e_debug_access"] }),
    item({ code: "BU-043", title: "Required test points accessible", category: "debug", priority: "should", instructions: "Probe each required test point.", expectedResult: "Key signals probeable.", tests: ["tc_p_testpoints"] }),

    // Wi-Fi / telemetry
    item({ code: "BU-050", title: "Wi-Fi connect", category: "wifi", instructions: "Connect to the test AP.", expectedResult: "Connects.", passCriteria: "Connects.", failCriteria: "No connect.", requirements: ["req_conn_001"], fmea: ["fmea_rf_001"], tests: ["tc_p_wifi"] }),
    item({ code: "BU-051", title: "RSSI logged", category: "wifi", instructions: "Log the RSSI at the bench.", expectedResult: "Usable RSSI reported.", measurementFields: ["rssi_dbm"], requirements: ["req_conn_002"], tests: ["tc_m_rssi"] }),
    item({ code: "BU-052", title: "Wi-Fi reconnect after interruption", category: "wifi", instructions: "Drop the AP / power-cycle the router.", expectedResult: "Reconnects automatically.", fmea: ["fmea_fw_001"], tests: ["tc_p_wifi", "tc_g_restart"] }),
    item({ code: "BU-053", title: "Telemetry JSON generated", category: "telemetry", instructions: "Trigger a telemetry cycle.", expectedResult: "Valid JSON with required fields.", passCriteria: "Valid payload.", failCriteria: "Malformed/missing fields.", requirements: ["req_tel_001"], tests: ["tc_p_telemetry"] }),
    item({ code: "BU-054", title: "Telemetry sent or mock-posted", category: "telemetry", instructions: "Confirm the payload is sent (or mock-posted).", expectedResult: "Payload leaves the device.", tests: ["tc_p_telemetry"] }),
    item({ code: "BU-055", title: "Freshness/offline behavior verified if backend available", category: "telemetry", priority: "should", instructions: "Force a gap; confirm fresh→stale→offline.", expectedResult: "States transition correctly.", requirements: ["req_tel_002"], tests: ["tc_g_freshness"] }),

    // Enclosure
    item({ code: "BU-060", title: "PCB fits enclosure", category: "enclosure", priority: "should", instructions: "Fit the board into the enclosure.", expectedResult: "Fits without stress." }),
    item({ code: "BU-061", title: "USB access works", category: "enclosure", priority: "should", instructions: "Confirm USB is reachable through the enclosure.", expectedResult: "USB accessible." }),
    item({ code: "BU-062", title: "Soil cable strain relief works", category: "enclosure", priority: "should", instructions: "Tug the soil cable.", expectedResult: "No strain on the connector.", tests: ["tc_e_strain"] }),
    item({ code: "BU-063", title: "Debug access still possible", category: "enclosure", priority: "should", instructions: "Attempt reflash/serial with the enclosure assembled.", expectedResult: "Debug still possible.", tests: ["tc_e_debug_access"] }),
    item({ code: "BU-064", title: "LED visible", category: "enclosure", priority: "should", instructions: "Check LED visibility through the enclosure.", expectedResult: "Usable visibility." }),
    item({ code: "BU-065", title: "Button accessible / protected", category: "enclosure", priority: "should", instructions: "Press the button through the enclosure.", expectedResult: "Usable but not accidental.", tests: ["tc_e_button_access"] }),
    item({ code: "BU-066", title: "QR / device label applied", category: "label_registry", priority: "should", instructions: "Apply and scan the QR/device label.", expectedResult: "Identity resolves.", tests: ["tc_r_label"] }),

    // Continuous
    item({ code: "BU-070", title: "30-minute bench soak", category: "continuous_run", instructions: "Run for 30 min logging telemetry.", expectedResult: "No crash in 30 min." }),
    item({ code: "BU-071", title: "24-hour bench run", category: "continuous_run", instructions: "Run for 24h logging telemetry.", expectedResult: "No unexplained crash in 24h.", tests: ["tc_m_24h"] }),
    item({ code: "BU-072", title: "7-day greenhouse run", category: "continuous_run", instructions: "Install in the greenhouse; run for 7 days.", expectedResult: "No unexplained crash in 7 days.", tests: ["tc_g_7day"] }),
  ];
}

export function buildDefaultBenchDevices(): PrototypeDevice[] {
  return Array.from({ length: 5 }, (_, i) => {
    const n = String(i + 1).padStart(3, "0");
    return {
      id: `dev_bench_${n}`,
      deviceId: `BLOOMII-BENCH-${n}`,
      humanLabel: `Bench board ${i + 1}`,
      hardwareRevisionId: "rev_0_3",
      pcbRevision: "Rev 0.1",
      assemblyDate: "",
      firmwareVersion: "",
      enclosureRevision: "",
      soilProbeId: "",
      status: "planned" as const,
      qaStatus: "not_started" as const,
      assignedLocation: "",
      assignedPilotUserCode: "",
      notes: "",
      linkedIssueIds: [],
      bringupRunIds: [],
      createdAt: NOW,
      updatedAt: NOW,
    };
  });
}
