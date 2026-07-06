import type {
  HardwareRequirement,
  RequirementCategory,
  RequirementPriority,
  RequirementStatus,
} from "./traceabilityTypes";

/**
 * Deterministic default Bloomii hardware requirements.
 *
 * Built directly from the Bloomii MVP architecture sketch. Every related-id
 * refers to a real block / net / pin / component / telemetry field / PCB
 * constraint / test case / risk / decision id in the default project so the
 * traceability engine can prove coverage out of the box.
 */

const NOW = "2026-07-04T00:00:00.000Z";

type ReqInput = {
  code: string;
  title: string;
  description: string;
  category: RequirementCategory;
  priority?: RequirementPriority;
  status?: RequirementStatus;
  source?: string;
  rationale: string;
  acceptanceCriteria: string[];
  blocks?: string[];
  components?: string[];
  nets?: string[];
  pins?: string[];
  firmware?: string[];
  telemetry?: string[];
  pcb?: string[];
  tests?: string[];
  qa?: string[];
  risks?: string[];
  fmea?: string[];
  decisions?: string[];
  openQuestions?: string[];
  notes?: string;
};

function req(input: ReqInput): HardwareRequirement {
  return {
    id: input.code.toLowerCase().replace(/[^a-z0-9]+/g, "_"),
    requirementCode: input.code,
    title: input.title,
    description: input.description,
    category: input.category,
    priority: input.priority ?? "must",
    status: input.status ?? "active",
    source: input.source ?? "Bloomii MVP hardware brief",
    rationale: input.rationale,
    acceptanceCriteria: input.acceptanceCriteria,
    relatedBlockIds: input.blocks ?? [],
    relatedComponentIds: input.components ?? [],
    relatedNetIds: input.nets ?? [],
    relatedPinMapIds: input.pins ?? [],
    relatedFirmwareModuleIds: input.firmware ?? [],
    relatedTelemetryFieldIds: input.telemetry ?? [],
    relatedPcbConstraintIds: input.pcb ?? [],
    relatedTestCaseIds: input.tests ?? [],
    relatedQaCheckIds: input.qa ?? [],
    relatedRiskIds: input.risks ?? [],
    relatedFmeaItemIds: input.fmea ?? [],
    relatedDecisionIds: input.decisions ?? [],
    relatedExpertFeedbackIds: [],
    relatedRevisionIds: [],
    openQuestions: input.openQuestions ?? [],
    notes: input.notes ?? "",
    createdAt: NOW,
    updatedAt: NOW,
  };
}

/** Build a fresh copy of the default Bloomii hardware requirements set. */
export function buildDefaultBloomiiRequirements(): HardwareRequirement[] {
  return [
    // ---------------- Power ----------------
    req({
      code: "REQ-PWR-001",
      title: "USB-powered device for Rev 0.1",
      description: "The device shall be USB-powered for Rev 0.1 (no battery-first architecture).",
      category: "power",
      rationale: "USB power keeps the first prototype simple, safe and low-voltage while the sensing story is proven.",
      acceptanceCriteria: [
        "USB-C power input block exists.",
        "5V input protection exists.",
        "3.3V regulator exists.",
        "USB-only pilot operation documented.",
        "Battery charger not required in Rev 0.1.",
      ],
      blocks: ["usb_power", "usb_protection", "regulator"],
      components: ["bom_j1", "bom_prot", "bom_u2"],
      nets: ["net_vbus_5v", "net_vbus_prot", "net_3v3"],
      pcb: ["pcb_usbc_mechanical", "pcb_usbc_water"],
      tests: ["tc_p_usb5v", "tc_p_short", "tc_p_3v3"],
      decisions: ["power_model", "battery_charger"],
    }),
    req({
      code: "REQ-PWR-002",
      title: "Stable 3.3V power for ESP32 and sensors",
      description: "The device shall provide a stable 3.3V rail able to survive ESP32 Wi-Fi current peaks.",
      category: "power",
      rationale: "Brownouts during Wi-Fi transmit would cause resets and unreliable telemetry.",
      acceptanceCriteria: [
        "3.3V regulator block exists.",
        "Current budget exists.",
        "Regulator candidate exists.",
        "Test point TP_3V3 exists.",
        "Power bring-up test exists.",
      ],
      blocks: ["regulator"],
      components: ["bom_u2"],
      nets: ["net_3v3"],
      pins: ["pin_3v3"],
      pcb: ["pcb_esp32_decoupling"],
      tests: ["tc_p_3v3", "tc_m_boot"],
      risks: ["risk_reg"],
    }),
    req({
      code: "REQ-PWR-003",
      title: "No mains-voltage switching in MVP",
      description: "The device shall avoid mains-voltage switching/control in the MVP.",
      category: "scope_exclusion",
      rationale: "Mains switching adds safety, certification and liability burden far beyond a monitoring MVP.",
      acceptanceCriteria: [
        "No relay/mains block exists as required.",
        "Excluded features list includes mains voltage and automation.",
      ],
      decisions: ["automation_outputs"],
      notes: "Verified against the project hard-exclusions (relays/mains-voltage switching, automation/actuators).",
    }),

    // ---------------- Compute / connectivity ----------------
    req({
      code: "REQ-CONN-001",
      title: "ESP32-class pre-certified Wi-Fi/BLE module",
      description: "The device shall use an ESP32-class pre-certified Wi-Fi/BLE-capable module or comparable module.",
      category: "compute_connectivity",
      rationale: "A pre-certified module avoids RF re-certification and de-risks connectivity for the MVP.",
      acceptanceCriteria: [
        "MCU block exists.",
        "Component mapping candidate exists.",
        "Antenna keepout PCB constraint exists.",
        "Debug/programming access exists.",
      ],
      blocks: ["esp32"],
      components: ["bom_u1"],
      nets: ["net_en", "net_boot"],
      pins: ["pin_en", "pin_boot"],
      firmware: ["fw_main", "fw_config"],
      pcb: ["pcb_antenna_keepout", "pcb_debug_access"],
      tests: ["tc_p_flash", "tc_p_boot"],
      risks: ["risk_wifi"],
      decisions: ["mcu_choice", "connectivity"],
    }),
    req({
      code: "REQ-CONN-002",
      title: "Report connectivity state and RSSI",
      description: "The device shall report connectivity state and RSSI where available.",
      category: "compute_connectivity",
      rationale: "Weak greenhouse Wi-Fi is a headline risk; RSSI + connectivity state make it diagnosable.",
      acceptanceCriteria: [
        "Firmware config includes RSSI.",
        "Telemetry field signal_strength exists.",
        "Backend freshness state exists.",
        "Wi-Fi greenhouse test exists.",
      ],
      blocks: ["esp32"],
      firmware: ["fw_wifi_manager", "fw_telemetry_client"],
      telemetry: ["signal_strength", "connectivity_status"],
      tests: ["tc_m_rssi", "tc_g_rssi"],
      risks: ["risk_wifi"],
    }),

    // ---------------- Sensing: temp / humidity ----------------
    req({
      code: "REQ-TH-001",
      title: "Measure greenhouse air temperature",
      description: "The device shall measure greenhouse air temperature.",
      category: "sensing_temperature_humidity",
      rationale: "Temperature is a core signal for greenhouse guidance.",
      acceptanceCriteria: [
        "Temp/RH sensor block exists.",
        "Firmware module exists.",
        "Telemetry field temperature_c exists.",
        "Reference comparison test exists.",
        "Sensor placement constraint exists.",
      ],
      blocks: ["temp_humidity", "i2c_pullups"],
      components: ["bom_u3"],
      nets: ["net_sda", "net_scl"],
      firmware: ["fw_sensors_temp_humidity"],
      telemetry: ["temperature_c"],
      pcb: ["pcb_temp_heat", "pcb_temp_airflow"],
      tests: ["tc_m_temp_ref", "tc_p_temp"],
      risks: ["risk_temp_bias"],
    }),
    req({
      code: "REQ-TH-002",
      title: "Measure relative humidity",
      description: "The device shall measure relative humidity.",
      category: "sensing_temperature_humidity",
      rationale: "Humidity/condensation is both a signal and a reliability hazard in greenhouses.",
      acceptanceCriteria: [
        "Temp/RH sensor block exists.",
        "Telemetry field humidity_percent exists.",
        "High-humidity/condensation test exists.",
        "Airflow/splash protection constraint exists.",
      ],
      blocks: ["temp_humidity"],
      firmware: ["fw_sensors_temp_humidity"],
      telemetry: ["humidity_percent"],
      pcb: ["pcb_temp_airflow"],
      tests: ["tc_g_humidity", "tc_e_condensation"],
      risks: ["risk_humidity"],
    }),

    // ---------------- Sensing: soil ----------------
    req({
      code: "REQ-SOIL-001",
      title: "Support one wired capacitive soil moisture probe",
      description: "The device shall support one wired capacitive soil moisture probe.",
      category: "sensing_soil",
      rationale: "Soil moisture drives watering guidance; the analog line must be protected before the ADC.",
      acceptanceCriteria: [
        "Soil connector block exists.",
        "Analog protection/filter block exists.",
        "ADC pin assignment exists.",
        "Telemetry field soil_moisture_raw exists.",
        "Dry/wet test exists.",
      ],
      blocks: ["soil_connector", "soil_protection"],
      components: ["bom_j2", "bom_rc1"],
      nets: ["net_soil_raw", "net_soil_adc"],
      pins: ["pin_adc"],
      firmware: ["fw_sensors_soil"],
      telemetry: ["soil_moisture_raw"],
      pcb: ["pcb_soil_analog_protection", "pcb_soil_adc1"],
      tests: ["tc_m_soil_drywet", "tc_p_soil_probe"],
      risks: ["risk_soil_var", "risk_adc2"],
      decisions: ["soil_probe"],
    }),
    req({
      code: "REQ-SOIL-002",
      title: "Present soil moisture as relative categories",
      description: "Soil moisture shall be presented as relative categories, not exact scientific water content.",
      category: "sensing_soil",
      rationale: "Capacitive probes vary by soil type; categories avoid over-claiming precision.",
      acceptanceCriteria: [
        "Firmware category mapping exists.",
        "Telemetry field soil_moisture_status exists.",
        "Documentation note exists.",
        "Pilot test checks category usefulness.",
      ],
      blocks: ["soil_connector"],
      firmware: ["fw_sensors_soil"],
      telemetry: ["soil_moisture_status"],
      tests: ["tc_g_soil_dry", "tc_g_watering"],
      risks: ["risk_soil_var"],
      notes: "Present readings as dry/drying/moist/wet categories rather than % volumetric water content.",
    }),

    // ---------------- Sensing: light ----------------
    req({
      code: "REQ-LIGHT-001",
      title: "Measure relative light level (optional)",
      description: "The device should measure relative light level if enclosure complexity remains acceptable.",
      category: "sensing_light",
      priority: "should",
      rationale: "Light context is useful but must not force a difficult optical enclosure in Rev 0.1.",
      acceptanceCriteria: [
        "Light sensor block exists or documented as deferred.",
        "Telemetry field light_level_raw exists if included.",
        "Optical exposure PCB/mechanical constraint exists.",
        "Saturation test exists.",
      ],
      blocks: ["light_sensor"],
      components: ["bom_u4"],
      firmware: ["fw_sensors_light"],
      telemetry: ["light_level_raw", "light_status"],
      pcb: ["pcb_light_optical"],
      tests: ["tc_m_light", "tc_e_light_window"],
      decisions: ["light_sensor"],
    }),

    // ---------------- User interaction / debug ----------------
    req({
      code: "REQ-UI-001",
      title: "Status LED",
      description: "The device shall include a status LED.",
      category: "user_interaction",
      rationale: "A simple LED communicates booting/connecting/online/error states at a glance.",
      acceptanceCriteria: [
        "Status LED block exists.",
        "LED GPIO net + pin assignment exists.",
        "Firmware status-LED module exists.",
        "LED state test exists.",
      ],
      blocks: ["status_led"],
      components: ["bom_d1"],
      nets: ["net_led"],
      pins: ["pin_led"],
      firmware: ["fw_status_led"],
      tests: ["tc_p_led"],
    }),
    req({
      code: "REQ-UI-002",
      title: "Pair / reset button",
      description: "The device shall include a pair/reset button.",
      category: "user_interaction",
      rationale: "A momentary button enables pairing and factory reset without exotic UI.",
      acceptanceCriteria: [
        "Button block exists.",
        "Button GPIO net + pin assignment exists.",
        "Firmware button module exists.",
        "Button input test exists.",
      ],
      blocks: ["button"],
      components: ["bom_sw1"],
      nets: ["net_btn"],
      pins: ["pin_btn"],
      firmware: ["fw_button_handler"],
      tests: ["tc_p_button"],
    }),
    req({
      code: "REQ-DBG-001",
      title: "Programming / debug access",
      description: "The device shall include programming/debug access.",
      category: "debug_test",
      rationale: "Reliable flashing and serial logs are essential for pilot firmware iteration.",
      acceptanceCriteria: [
        "Debug/programming header block exists.",
        "UART + boot/reset nets exist.",
        "Debug-access PCB constraint exists.",
        "Programming test exists.",
      ],
      blocks: ["debug_header"],
      components: ["bom_j3"],
      nets: ["net_tx", "net_rx", "net_en", "net_boot"],
      pins: ["pin_tx", "pin_rx", "pin_en", "pin_boot"],
      pcb: ["pcb_debug_access"],
      tests: ["tc_p_flash", "tc_e_debug_access"],
    }),
    req({
      code: "REQ-DBG-002",
      title: "Test points for core rails and signals",
      description: "The device shall include test points for the core rails and signals.",
      category: "debug_test",
      rationale: "Exposed pads make bench bring-up and fault-finding possible on the first boards.",
      acceptanceCriteria: [
        "Test point bank block exists.",
        "Test-point PCB constraint exists.",
        "Test-point accessibility test exists.",
      ],
      blocks: ["test_points"],
      components: ["bom_tp"],
      pcb: ["pcb_test_points"],
      tests: ["tc_p_testpoints"],
    }),

    // ---------------- Telemetry / firmware ----------------
    req({
      code: "REQ-TEL-001",
      title: "Versioned telemetry payload",
      description: "The device shall generate a versioned telemetry payload.",
      category: "telemetry",
      rationale: "A versioned contract lets the backend evolve without breaking older devices.",
      acceptanceCriteria: [
        "Telemetry payload_version field exists.",
        "Device identity fields exist.",
        "Firmware telemetry module exists.",
        "Telemetry payload test exists.",
      ],
      firmware: ["fw_telemetry_client"],
      telemetry: ["payload_version", "device_id", "recorded_at", "firmware_version"],
      tests: ["tc_m_telemetry", "tc_p_telemetry"],
    }),
    req({
      code: "REQ-TEL-002",
      title: "Stale/offline data handling",
      description: "The device shall support stale/offline data handling via backend/app freshness rules.",
      category: "telemetry",
      rationale: "Stale data shown as current would mislead growers; freshness state is mandatory.",
      acceptanceCriteria: [
        "Backend received_at + freshness rules exist.",
        "Connectivity status field exists.",
        "Freshness-state test exists.",
      ],
      firmware: ["fw_wifi_manager"],
      telemetry: ["received_at", "connectivity_status"],
      tests: ["tc_g_freshness"],
    }),
    req({
      code: "REQ-FW-001",
      title: "Handle sensor read failures",
      description: "Firmware shall handle sensor read failures.",
      category: "firmware_support",
      rationale: "A single failing sensor must not crash the device or emit garbage as valid data.",
      acceptanceCriteria: [
        "Firmware sensor modules exist.",
        "Aggregate sensor_status field exists.",
        "Open/failed sensor test exists.",
      ],
      firmware: ["fw_sensors_temp_humidity", "fw_sensors_soil", "fw_device_status"],
      telemetry: ["sensor_status"],
      tests: ["tc_p_soil_open"],
    }),
    req({
      code: "REQ-FW-002",
      title: "Recover from temporary Wi-Fi outage",
      description: "Firmware shall recover from a temporary Wi-Fi outage where possible.",
      category: "firmware_support",
      rationale: "Greenhouse Wi-Fi is intermittent; the device must reconnect without manual intervention.",
      acceptanceCriteria: [
        "Firmware wifi manager module exists.",
        "Connect/reconnect test exists.",
        "Restart-recovery test exists.",
      ],
      firmware: ["fw_wifi_manager"],
      tests: ["tc_p_wifi", "tc_g_restart"],
      risks: ["risk_wifi"],
    }),
    req({
      code: "REQ-FW-003",
      title: "Expose firmware version and device identity",
      description: "Firmware shall expose firmware version and device identity.",
      category: "firmware_support",
      rationale: "Per-device version + identity are required to support and debug a pilot fleet.",
      acceptanceCriteria: [
        "Firmware device-status + telemetry modules exist.",
        "firmware_version + device_id telemetry fields exist.",
        "Firmware version tracking test exists.",
      ],
      firmware: ["fw_device_status", "fw_telemetry_client"],
      telemetry: ["firmware_version", "device_id"],
      tests: ["tc_r_fw_version"],
    }),

    // ---------------- Enclosure / environment ----------------
    req({
      code: "REQ-ENV-001",
      title: "Designed for high-humidity greenhouse conditions",
      description: "The device shall be designed for high-humidity private greenhouse conditions.",
      category: "enclosure_environment",
      rationale: "Humidity, condensation and splashes are the main environmental failure mode.",
      acceptanceCriteria: [
        "Enclosure/mechanical notes block exists.",
        "Moisture-related PCB constraints exist.",
        "Humidity/condensation/splash tests exist.",
      ],
      blocks: ["enclosure_notes"],
      pcb: ["pcb_usbc_water", "pcb_conformal_coating"],
      tests: ["tc_e_splash", "tc_e_condensation", "tc_g_humidity"],
      risks: ["risk_humidity"],
      decisions: ["enclosure_ip"],
    }),
    req({
      code: "REQ-ENV-002",
      title: "Temp/RH sensor measures greenhouse air",
      description: "The temp/RH sensor shall measure greenhouse air rather than PCB/enclosure heat.",
      category: "enclosure_environment",
      rationale: "Self-heating or trapped air biases readings and triggers false alerts.",
      acceptanceCriteria: [
        "Sensor exposure zone note exists.",
        "Sensor heat/airflow PCB constraints exist.",
        "Enclosure temp-bias test exists.",
      ],
      blocks: ["temp_humidity", "sensor_zone_note"],
      pcb: ["pcb_temp_heat", "pcb_temp_airflow"],
      tests: ["tc_e_temp_bias", "tc_e_sun_false"],
      risks: ["risk_temp_bias", "risk_airflow"],
      decisions: ["temp_rh_placement"],
    }),
    req({
      code: "REQ-ENV-003",
      title: "Soil connector accounts for wet/dirty handling",
      description: "The soil probe connector shall account for wet/dirty handling and cable strain.",
      category: "enclosure_environment",
      rationale: "The soil cable is the most abused mechanical interface; it must resist strain and moisture.",
      acceptanceCriteria: [
        "Soil connector block exists.",
        "Soil connector edge/mechanical PCB constraint exists.",
        "Strain-relief + probe-swap tests exist.",
      ],
      blocks: ["soil_connector"],
      pcb: ["pcb_soil_connector_edge"],
      tests: ["tc_e_strain", "tc_r_probe_swap"],
      risks: ["risk_probe_conn"],
      decisions: ["soil_connector"],
    }),
    req({
      code: "REQ-ENV-004",
      title: "Realistic optical exposure for light sensor",
      description: "The light sensor shall have realistic optical exposure if included.",
      category: "enclosure_environment",
      priority: "should",
      rationale: "A blocked or glare-saturated window makes the light reading useless.",
      acceptanceCriteria: [
        "Light sensor + exposure-zone notes exist if light is included.",
        "Optical exposure PCB constraint exists.",
        "Window exposure test exists.",
      ],
      blocks: ["light_sensor", "sensor_zone_note"],
      pcb: ["pcb_light_optical"],
      tests: ["tc_e_light_window"],
    }),
    req({
      code: "REQ-ENV-005",
      title: "Enclosure balances moisture protection with airflow",
      description: "The enclosure shall balance moisture protection with airflow.",
      category: "enclosure_environment",
      rationale: "Sealing for moisture starves the sensor of air; the two must be co-designed.",
      acceptanceCriteria: [
        "Enclosure notes capture the airflow/moisture trade-off.",
        "Board-zone + airflow PCB constraints exist.",
        "Airflow test exists.",
      ],
      blocks: ["enclosure_notes"],
      pcb: ["pcb_board_zones", "pcb_temp_airflow"],
      tests: ["tc_e_airflow"],
      risks: ["risk_airflow"],
    }),

    // ---------------- Manufacturing / pilot ----------------
    req({
      code: "REQ-MFG-001",
      title: "Reviewable by electronics experts before PCB manufacture",
      description: "The design shall be reviewable by electronics experts before PCB manufacture.",
      category: "manufacturing",
      rationale: "A structured, exportable design pack is required so a qualified engineer can review before spend.",
      acceptanceCriteria: [
        "Silkscreen/labeling PCB constraint exists.",
        "Pilot safety/limitations review test exists.",
        "Export packs are available for review.",
      ],
      pcb: ["pcb_silkscreen"],
      tests: ["tc_r_safety"],
    }),
    req({
      code: "REQ-MFG-002",
      title: "Rev 0.1 suitable for tiny prototype batch only after review",
      description: "Rev 0.1 shall be suitable for a tiny prototype batch only after expert review.",
      category: "manufacturing",
      rationale: "Prototype boards must not be ordered before review and a stability soak.",
      acceptanceCriteria: [
        "14-day stability run test exists.",
        "Design is labelled prototype-only, not manufacturing-ready.",
      ],
      tests: ["tc_r_14day"],
    }),
    req({
      code: "REQ-MFG-003",
      title: "Device ID / QR label plan",
      description: "The design shall include a device ID/QR label plan.",
      category: "manufacturing",
      rationale: "Every pilot unit needs a stable, scannable identity for support and registry.",
      acceptanceCriteria: [
        "Device label PCB constraint exists.",
        "Label/QR/device-identity test exists.",
      ],
      pcb: ["pcb_device_label"],
      tests: ["tc_r_label"],
    }),
    req({
      code: "REQ-MFG-004",
      title: "QA checklist and device registry for pilot units",
      description: "Pilot units shall have a QA checklist and a device registry.",
      category: "pilot_readiness",
      rationale: "Traceable QA + registry are the minimum discipline for a supported pilot.",
      acceptanceCriteria: [
        "Device registry tracking test exists.",
        "Label/identity test exists.",
        "A QA procedure is defined for pilot units.",
      ],
      tests: ["tc_r_registry", "tc_r_label"],
    }),
    req({
      code: "REQ-MFG-005",
      title: "No pilot batch until bring-up and greenhouse tests pass",
      description: "The design shall not proceed to 10–20 pilot units until first board bring-up and greenhouse tests pass.",
      category: "pilot_readiness",
      rationale: "Scaling before the first board and greenhouse tests pass risks a fleet of faulty units.",
      acceptanceCriteria: [
        "Power + programming bring-up tests exist.",
        "7-day greenhouse run test exists.",
        "Pilot stop-gates block scaling until these pass.",
      ],
      tests: ["tc_p_3v3", "tc_p_flash", "tc_g_7day"],
    }),

    // ---------------- Scope exclusions ----------------
    req({
      code: "REQ-EXCL-001",
      title: "Exclude camera",
      description: "The MVP shall exclude a camera.",
      category: "scope_exclusion",
      rationale: "A camera adds cost, privacy and processing burden far beyond the monitoring MVP.",
      acceptanceCriteria: ["No camera block exists.", "Camera is in the hard-exclusions list."],
      notes: "Verified against hard-exclusions (Camera).",
    }),
    req({
      code: "REQ-EXCL-002",
      title: "Exclude pH/EC/nutrient sensing",
      description: "The MVP shall exclude pH/EC/nutrient sensing.",
      category: "scope_exclusion",
      rationale: "Wet-chemistry sensing needs calibration and maintenance unsuited to a first MVP.",
      acceptanceCriteria: ["No pH/EC/nutrient block exists.", "pH and EC are in the hard-exclusions list."],
      decisions: ["ph_ec_co2"],
      notes: "Verified against hard-exclusions (pH sensor, EC sensor).",
    }),
    req({
      code: "REQ-EXCL-003",
      title: "Exclude CO₂",
      description: "The MVP shall exclude CO₂ sensing.",
      category: "scope_exclusion",
      rationale: "CO₂ sensing adds cost/power without being core to the first watering/climate story.",
      acceptanceCriteria: ["No CO₂ block exists.", "CO₂ is in the hard-exclusions list."],
      decisions: ["ph_ec_co2"],
      notes: "Verified against hard-exclusions (CO₂ sensor).",
    }),
    req({
      code: "REQ-EXCL-004",
      title: "Exclude automation outputs",
      description: "The MVP shall exclude automation outputs.",
      category: "scope_exclusion",
      rationale: "Actuation adds safety and liability burden; the MVP monitors and advises only.",
      acceptanceCriteria: ["No automation/actuator block exists.", "Automation is in the hard-exclusions list."],
      decisions: ["automation_outputs"],
      notes: "Verified against hard-exclusions (Automation / actuators; Valves / fans / grow lights).",
    }),
    req({
      code: "REQ-EXCL-005",
      title: "Exclude wireless smart pods",
      description: "The MVP shall exclude wireless smart pods.",
      category: "scope_exclusion",
      rationale: "A multi-node wireless system is a separate product; it would balloon MVP scope.",
      acceptanceCriteria: ["No wireless pod/gateway block exists.", "Wireless smart pods are in the hard-exclusions list."],
      decisions: ["wireless_pods"],
      notes: "Verified against hard-exclusions (Wireless smart pods, Gateway architecture).",
    }),
    req({
      code: "REQ-EXCL-006",
      title: "Exclude solar charging and battery-first architecture",
      description: "The MVP shall exclude solar charging and a battery-first architecture.",
      category: "scope_exclusion",
      rationale: "Solar/battery-first power is a major design shift best deferred past the USB MVP.",
      acceptanceCriteria: [
        "No solar charger / battery-first block is required.",
        "Solar charging is in the hard-exclusions list.",
        "Battery sense footprint stays optional/deferred.",
      ],
      decisions: ["battery_charger", "power_model"],
      notes: "Verified against hard-exclusions (Solar charging) and USB-first power decision.",
    }),
  ];
}
