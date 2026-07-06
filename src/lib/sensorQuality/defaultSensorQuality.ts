import type {
  CalibrationLogTemplate,
  DataQualityRule,
  PlausibilityRange,
  SensorCalibrationProcedure,
  SensorQualityFlag,
  SensorTrustState,
} from "./sensorQualityTypes";
import { SENSOR_TYPES } from "./sensorQualityTypes";

/**
 * Deterministic default Bloomii sensor-quality content — calibration
 * procedures, data-quality rules, flags, log templates and plausibility ranges,
 * pre-linked to real block / test-case / FMEA / requirement ids.
 */

type ProcInput = Omit<SensorCalibrationProcedure, "id" | "relatedRequirementIds" | "relatedBlockIds" | "relatedTestCaseIds" | "relatedFmeaItemIds" | "notes"> & {
  requirements?: string[];
  blocks?: string[];
  tests?: string[];
  fmea?: string[];
  notes?: string;
};

function proc(input: ProcInput): SensorCalibrationProcedure {
  return {
    id: input.code.toLowerCase().replace(/[^a-z0-9]+/g, "_"),
    code: input.code,
    sensorType: input.sensorType,
    title: input.title,
    purpose: input.purpose,
    stage: input.stage,
    equipment: input.equipment,
    setup: input.setup,
    steps: input.steps,
    dataToRecord: input.dataToRecord,
    passCriteria: input.passCriteria,
    failCriteria: input.failCriteria,
    frequency: input.frequency,
    relatedRequirementIds: input.requirements ?? [],
    relatedBlockIds: input.blocks ?? [],
    relatedTestCaseIds: input.tests ?? [],
    relatedFmeaItemIds: input.fmea ?? [],
    notes: input.notes ?? "",
  };
}

export function buildDefaultCalibrationProcedures(): SensorCalibrationProcedure[] {
  return [
    proc({
      code: "CAL-TEMP-001",
      sensorType: "temperature",
      title: "Reference comparison",
      purpose: "Compare Bloomii temperature readings to a reference thermometer.",
      stage: "module_prototype",
      equipment: ["Reference thermometer", "Bloomii prototype", "Stable indoor environment", "Greenhouse environment"],
      setup: "Place the Bloomii sensor next to a trusted reference thermometer.",
      steps: ["Log reference and Bloomii values every 5–15 min", "Compare the offset", "Repeat inside the enclosure", "Repeat near the greenhouse mounting position"],
      dataToRecord: ["Timestamp", "Reference temp", "Bloomii temp", "Offset", "Location", "Enclosed (y/n)"],
      passCriteria: "Readings are plausible and the offset is understood; enclosure bias documented.",
      failCriteria: "Large or unstable deviation from the reference.",
      frequency: "Once per revision; re-check after enclosure changes.",
      requirements: ["req_th_001", "req_env_002"],
      blocks: ["temp_humidity", "sensor_zone_note"],
      tests: ["tc_m_temp_ref", "tc_p_temp"],
      fmea: ["fmea_th_001"],
    }),
    proc({
      code: "CAL-TEMP-002",
      sensorType: "temperature",
      title: "Direct-sun false-high test",
      purpose: "Identify enclosure/sun bias.",
      stage: "enclosure_test",
      equipment: ["Reference thermometer", "Direct sun + shade positions"],
      setup: "Expose the enclosed device to direct sun and to shade, alongside a reference.",
      steps: ["Log temp in direct sun vs shade", "Compare to the reference", "Note any placement/shielding needed"],
      dataToRecord: ["Temp in sun", "Temp in shade", "Reference temp", "Bias"],
      passCriteria: "Placement/shielding strategy understood; warnings added if direct sun causes bias.",
      failCriteria: "Severe sun-driven false-high with no viable mitigation.",
      frequency: "Once per enclosure revision.",
      blocks: ["temp_humidity", "sensor_zone_note", "enclosure_notes"],
      tests: ["tc_e_sun_false", "tc_e_temp_bias"],
      fmea: ["fmea_th_001"],
    }),
    proc({
      code: "CAL-HUM-001",
      sensorType: "humidity",
      title: "Humidity reference / overnight test",
      purpose: "Check humidity behaviour and recovery.",
      stage: "greenhouse_test",
      equipment: ["Reference hygrometer (if available)", "Greenhouse overnight conditions"],
      setup: "Run the device overnight in the greenhouse.",
      steps: ["Log overnight greenhouse humidity", "Observe condensation", "Compare the trend to a reference if available"],
      dataToRecord: ["Timestamp", "Bloomii RH", "Reference RH", "Condensation observed"],
      passCriteria: "The sensor recovers and remains plausible.",
      failCriteria: "Sensor sticks, fails, or reads implausibly after a humid night.",
      frequency: "At least once in real greenhouse conditions.",
      requirements: ["req_th_002", "req_env_001"],
      blocks: ["temp_humidity"],
      tests: ["tc_g_humidity"],
      fmea: ["fmea_th_002"],
    }),
    proc({
      code: "CAL-HUM-002",
      sensorType: "humidity",
      title: "Condensation exposure observation",
      purpose: "Observe realistic condensation risk without directly soaking the device.",
      stage: "enclosure_test",
      equipment: ["Cold/warm cycling", "Low-voltage device only"],
      setup: "Cool then warm the device to provoke condensation. Do NOT soak or submerge.",
      steps: ["Cool then warm the device", "Inspect where condensation forms/drips", "Document the condensation path"],
      dataToRecord: ["Condensation locations", "Any malfunction"],
      passCriteria: "No obvious failure; condensation path documented.",
      failCriteria: "Condensation pools on sensitive parts or causes a fault.",
      frequency: "Once per enclosure revision.",
      blocks: ["temp_humidity", "enclosure_notes"],
      tests: ["tc_e_condensation", "tc_g_condensation"],
      fmea: ["fmea_th_002"],
    }),
    proc({
      code: "CAL-SOIL-001",
      sensorType: "soil_moisture",
      title: "Dry/wet category test",
      purpose: "Validate that raw readings distinguish dry, moist and wet states.",
      stage: "module_prototype",
      equipment: ["Soil samples: dry, moist, wet", "Capacitive probe"],
      setup: "Read the probe in dry, moist and wet soil samples.",
      steps: ["Read in dry soil", "Read in moist soil", "Read in wet soil", "Record raw + averaged ADC + category"],
      dataToRecord: ["Raw ADC", "Averaged ADC", "Category", "Soil description"],
      passCriteria: "Categories distinguish the dry/wet trend.",
      failCriteria: "Overlapping/indistinguishable values.",
      frequency: "Once per probe/firmware change.",
      requirements: ["req_soil_001", "req_soil_002"],
      blocks: ["soil_connector", "soil_protection"],
      tests: ["tc_m_soil_drywet", "tc_p_soil_probe"],
      fmea: ["fmea_soil_001"],
    }),
    proc({
      code: "CAL-SOIL-002",
      sensorType: "soil_moisture",
      title: "Soil type variation test",
      purpose: "Understand limitations across compost/soil mixes.",
      stage: "module_prototype",
      equipment: ["2–3 soil/compost types"],
      setup: "Repeat the dry/wet reads across several soil types.",
      steps: ["Repeat dry/wet reads in 2–3 soil types", "Compare the category thresholds"],
      dataToRecord: ["Soil type", "Raw ADC", "Category", "Water state"],
      passCriteria: "Category wording stays conservative; app copy says the measurement is near the probe.",
      failCriteria: "Unusable variation between soil types with no conservative wording.",
      frequency: "Once during prototype.",
      requirements: ["req_soil_002"],
      blocks: ["soil_connector"],
      tests: ["tc_m_soil_type"],
      fmea: ["fmea_soil_001"],
    }),
    proc({
      code: "CAL-SOIL-003",
      sensorType: "soil_moisture",
      title: "Probe disconnect / short plausibility test",
      purpose: "Detect missing/implausible readings.",
      stage: "pcb_bringup",
      equipment: ["Probe connect/disconnect"],
      setup: "Read the soil ADC with the probe connected, disconnected and shorted.",
      steps: ["Read with the probe disconnected (open)", "Read with the probe shorted", "Confirm firmware can flag error/unknown"],
      dataToRecord: ["Raw value (open)", "Raw value (short)", "Flag produced"],
      passCriteria: "Firmware/telemetry can flag error or unknown for the implausible/open case.",
      failCriteria: "An open/short reads as a plausible mid value with no flag.",
      frequency: "Once per firmware change.",
      blocks: ["soil_protection", "soil_connector"],
      tests: ["tc_p_soil_open"],
      fmea: ["fmea_soil_003"],
    }),
    proc({
      code: "CAL-LIGHT-001",
      sensorType: "light",
      title: "Greenhouse light range test",
      purpose: "Check shade, bright, direct sun and saturation.",
      stage: "greenhouse_test",
      equipment: ["Shade / bright / direct-sun positions"],
      setup: "Read the light sensor across shade, bright and direct-sun conditions.",
      steps: ["Read in shade", "Read in bright light", "Read in direct sun", "Note saturation"],
      dataToRecord: ["Condition", "Raw value", "Saturated (y/n)"],
      passCriteria: "The sensor produces a useful relative pattern or is deferred; no PAR/PPFD claims.",
      failCriteria: "Always saturated or no response, with no plan.",
      frequency: "Once during greenhouse testing.",
      requirements: ["req_light_001"],
      blocks: ["light_sensor"],
      tests: ["tc_m_light", "tc_e_light_window", "tc_g_light_curve"],
      fmea: ["fmea_light_001"],
    }),
    proc({
      code: "CAL-WIFI-001",
      sensorType: "wifi_rssi",
      title: "Greenhouse RSSI and reconnect test",
      purpose: "Validate connectivity in a real greenhouse.",
      stage: "greenhouse_test",
      equipment: ["Greenhouse mounting positions", "RSSI logging"],
      setup: "Log RSSI at the intended mounting positions and force outages.",
      steps: ["Log RSSI near the router", "Log RSSI at the greenhouse spot", "Force an outage and confirm reconnect"],
      dataToRecord: ["Location", "RSSI (dBm)", "Connected (y/n)", "Reconnect time"],
      passCriteria: "RSSI logged; offline/reconnect behaviour understood.",
      failCriteria: "No usable signal and no plan.",
      frequency: "Once per mounting concept.",
      requirements: ["req_conn_002"],
      blocks: ["esp32"],
      tests: ["tc_m_rssi", "tc_g_rssi"],
      fmea: ["fmea_rf_001"],
    }),
    proc({
      code: "CAL-PWR-001",
      sensorType: "power_reboot",
      title: "Reboot / brownout observation",
      purpose: "Detect instability.",
      stage: "greenhouse_test",
      equipment: ["Continuous-run logging"],
      setup: "Run the device continuously and log reboots/brownouts.",
      steps: ["Run continuously for 24h+", "Log any reboot reason if feasible", "Correlate with Wi-Fi transmit / power events"],
      dataToRecord: ["Uptime", "Boot count", "Reboot reason", "Event"],
      passCriteria: "Firmware reports the reboot reason if feasible; the continuous run is stable.",
      failCriteria: "Repeated unexplained reboots.",
      frequency: "Every revision.",
      blocks: ["regulator", "esp32"],
      tests: ["tc_m_24h", "tc_g_7day", "tc_p_3v3"],
      fmea: ["fmea_pwr_001"],
    }),
  ];
}

type RuleInput = Omit<DataQualityRule, "id" | "notes"> & { notes?: string };

function rule(input: RuleInput): DataQualityRule {
  return { id: input.ruleCode.toLowerCase().replace(/[^a-z0-9]+/g, "_"), notes: "", ...input };
}

export function buildDefaultDataQualityRules(): DataQualityRule[] {
  return [
    rule({ ruleCode: "DQR-TEMP-001", signal: "temperature_c", title: "Temperature plausible range", description: "Temperature outside a broad greenhouse-expected range is suspect.", ruleType: "range_check", severity: "warning", conditionDescription: "Warn if outside a broad expected range unless a sensor error or clear seasonal context explains it.", firmwareImplication: "Optionally clamp/flag; do not hard-reject seasonal extremes.", telemetryImplication: "Set sensor_status to implausible / low_confidence.", appImplication: "Show the value cautiously or as unknown; avoid alarming on a single spike.", testMethod: "Reference comparison (CAL-TEMP-001)", status: "active" }),
    rule({ ruleCode: "DQR-TEMP-002", signal: "temperature_c", title: "Temperature sudden jump", description: "A rapid jump can indicate sun/enclosure bias or a sensor issue.", ruleType: "rate_of_change", severity: "warning", conditionDescription: "Warn if the change between readings exceeds a plausible rate of change.", firmwareImplication: "Optionally smooth/average; flag rapid jumps.", telemetryImplication: "Set low_confidence on a suspect jump.", appImplication: "Do not fire a hard alert on a single rapid jump.", testMethod: "Direct-sun test (CAL-TEMP-002)", status: "active" }),
    rule({ ruleCode: "DQR-HUM-001", signal: "humidity_percent", title: "Humidity range 0–100%", description: "Relative humidity must be within 0–100%.", ruleType: "range_check", severity: "error", conditionDescription: "Error if outside 0–100%.", firmwareImplication: "Reject/flag out-of-range values.", telemetryImplication: "Set sensor_status to sensor_error.", appImplication: "Do not display an out-of-range value.", testMethod: "Overnight humidity test (CAL-HUM-001)", status: "active" }),
    rule({ ruleCode: "DQR-HUM-002", signal: "humidity_percent", title: "Sustained near-saturation", description: "Sustained ~100% may be condensation or a real saturation.", ruleType: "saturation", severity: "warning", conditionDescription: "Flag sustained values at/near 100% for interpretation.", firmwareImplication: "Flag prolonged saturation.", telemetryImplication: "Set saturated / low_confidence for interpretation.", appImplication: "Explain that this may be condensation, not a fault.", testMethod: "Condensation observation (CAL-HUM-002)", status: "active" }),
    rule({ ruleCode: "DQR-SOIL-001", signal: "soil_moisture_raw", title: "Soil raw missing", description: "No soil raw value received.", ruleType: "missing_data", severity: "warning", conditionDescription: "If the soil raw value is missing, set the soil status to unknown.", firmwareImplication: "Emit soil_moisture_status = unknown when the read fails.", telemetryImplication: "soil_moisture_status = unknown.", appImplication: "Show soil as unknown, not as a stale value.", testMethod: "Disconnect test (CAL-SOIL-003)", status: "active" }),
    rule({ ruleCode: "DQR-SOIL-002", signal: "soil_moisture_raw", title: "Soil raw out of expected ADC range", description: "Raw ADC outside the expected 0–4095 window is implausible.", ruleType: "range_check", severity: "warning", conditionDescription: "Flag implausible if outside the expected ADC range.", firmwareImplication: "Flag out-of-range raw values.", telemetryImplication: "soil_moisture_status = implausible.", appImplication: "Down-weight or hide an implausible soil reading.", testMethod: "Dry/wet test (CAL-SOIL-001)", status: "active" }),
    rule({ ruleCode: "DQR-SOIL-003", signal: "soil_moisture_raw", title: "Probe disconnected", description: "An open-circuit pattern or a detect pin indicates a missing probe.", ruleType: "disconnected_probe", severity: "error", conditionDescription: "If the reading matches the open-circuit pattern or the detect pin indicates missing, mark disconnected.", firmwareImplication: "Detect open/short and set disconnected.", telemetryImplication: "soil_moisture_status = disconnected.", appImplication: "Prompt the user to check the probe.", testMethod: "Disconnect test (CAL-SOIL-003)", status: "active" }),
    rule({ ruleCode: "DQR-SOIL-004", signal: "soil_moisture_status", title: "Soil category low confidence", description: "Soil categories are low-confidence until calibrated.", ruleType: "calibration_required", severity: "info", conditionDescription: "If dry/wet calibration has not been performed, mark the category low-confidence.", firmwareImplication: "Optionally emit a calibration flag.", telemetryImplication: "Attach low_confidence to the soil category.", appImplication: "Say the soil reading is a rough guide near the probe.", testMethod: "Dry/wet + soil-type tests (CAL-SOIL-001/002)", status: "active" }),
    rule({ ruleCode: "DQR-LIGHT-001", signal: "light_level_raw", title: "Light saturation", description: "The light sensor can max out in direct greenhouse sun.", ruleType: "saturation", severity: "info", conditionDescription: "If the sensor reads at/near its maximum, mark it saturated.", firmwareImplication: "Detect the max-value plateau.", telemetryImplication: "light_status = saturated.", appImplication: "Present light as context only; no PAR/PPFD claim.", testMethod: "Light range test (CAL-LIGHT-001)", status: "active" }),
    rule({ ruleCode: "DQR-LIGHT-002", signal: "light_level_raw", title: "Light unavailable", description: "The light sensor may be deferred or failed.", ruleType: "sensor_error", severity: "info", conditionDescription: "If the light sensor is deferred or failed, recommendations must not depend on light.", firmwareImplication: "Omit or flag light when unavailable.", telemetryImplication: "light_status = unknown / field omitted.", appImplication: "Do not base guidance on missing light.", testMethod: "Light range test (CAL-LIGHT-001)", status: "active" }),
    rule({ ruleCode: "DQR-WIFI-001", signal: "signal_strength", title: "RSSI weak", description: "A weak RSSI degrades connectivity reliability.", ruleType: "range_check", severity: "warning", conditionDescription: "Mark connectivity degraded if RSSI is below a user-set threshold.", firmwareImplication: "Report RSSI; consider buffering/retry when weak.", telemetryImplication: "connectivity_status = degraded.", appImplication: "Warn the user about a weak signal / possible gaps.", testMethod: "RSSI test (CAL-WIFI-001)", status: "active" }),
    rule({ ruleCode: "DQR-TEL-001", signal: "received_at", title: "Stale data", description: "The latest reading is older than the freshness threshold.", ruleType: "stale_data", severity: "warning", conditionDescription: "If the latest reading exceeds the freshness threshold, mark it stale.", firmwareImplication: "Heartbeat so gaps are detectable.", telemetryImplication: "Freshness = stale/offline based on received_at.", appImplication: "Show a clear stale/offline state, never a stale value as current.", testMethod: "Freshness test (tc_g_freshness)", status: "active" }),
    rule({ ruleCode: "DQR-PWR-001", signal: "power_status", title: "Reboot detected", description: "An uptime drop or boot-count increment indicates a reboot.", ruleType: "reboot_detected", severity: "info", conditionDescription: "If uptime drops or the boot count increments, record a reboot.", firmwareImplication: "Report the reboot reason if feasible.", telemetryImplication: "Include reset_reason / boot_count (future fields).", appImplication: "Note instability if reboots are frequent.", testMethod: "Reboot observation (CAL-PWR-001)", status: "active" }),
  ];
}

export function buildDefaultQualityFlags(): SensorQualityFlag[] {
  return [
    { id: "flag_ok", fieldName: "sensor_status", flagValue: "ok", meaning: "Reading is within plausible bounds.", recommendedUserHandling: "Show normally.", recommendedDeveloperHandling: "Use in recommendations." },
    { id: "flag_low_confidence", fieldName: "sensor_status", flagValue: "low_confidence", meaning: "Reading is usable but uncalibrated/uncertain.", recommendedUserHandling: "Show with a soft caveat.", recommendedDeveloperHandling: "Down-weight; avoid firm claims." },
    { id: "flag_calibration_required", fieldName: "soil_moisture_status", flagValue: "calibration_required", meaning: "Calibration not yet performed.", recommendedUserHandling: "Treat as a rough guide.", recommendedDeveloperHandling: "Prompt calibration; keep wording conservative." },
    { id: "flag_sensor_error", fieldName: "sensor_status", flagValue: "sensor_error", meaning: "The sensor reported an error / out-of-range.", recommendedUserHandling: "Show a fault state.", recommendedDeveloperHandling: "Do not use the value." },
    { id: "flag_stale", fieldName: "connectivity_status", flagValue: "stale", meaning: "Data is older than the freshness threshold.", recommendedUserHandling: "Show stale/offline, not the old value as current.", recommendedDeveloperHandling: "Exclude from live alerts." },
    { id: "flag_saturated", fieldName: "light_status", flagValue: "saturated", meaning: "The sensor is at its maximum range.", recommendedUserHandling: "Explain it is very bright / saturated.", recommendedDeveloperHandling: "Cap; do not treat as absolute." },
    { id: "flag_disconnected", fieldName: "soil_moisture_status", flagValue: "disconnected", meaning: "The probe appears disconnected.", recommendedUserHandling: "Prompt to check the probe.", recommendedDeveloperHandling: "Do not use; set unknown." },
    { id: "flag_implausible", fieldName: "sensor_status", flagValue: "implausible", meaning: "The value is outside plausible bounds.", recommendedUserHandling: "Hide or heavily caveat.", recommendedDeveloperHandling: "Down-weight; investigate." },
    { id: "flag_estimated", fieldName: "sensor_status", flagValue: "estimated", meaning: "The value is derived/estimated, not directly measured.", recommendedUserHandling: "Label as an estimate.", recommendedDeveloperHandling: "Mark provenance clearly." },
    { id: "flag_unknown", fieldName: "sensor_status", flagValue: "unknown", meaning: "State cannot be determined.", recommendedUserHandling: "Show unknown, not a guess.", recommendedDeveloperHandling: "Fail safe; avoid recommendations." },
  ];
}

export function buildDefaultLogTemplates(): CalibrationLogTemplate[] {
  return [
    { id: "log_temp_reference", title: "Temperature reference log", sensorType: "temperature", fileBaseName: "temp_reference_log", fields: ["timestamp", "reference_temp_c", "bloomii_temp_c", "offset_c", "location", "enclosed_y_n", "notes"], exportFormat: "csv" },
    { id: "log_humidity_overnight", title: "Humidity overnight log", sensorType: "humidity", fileBaseName: "humidity_overnight_log", fields: ["timestamp", "bloomii_rh_percent", "reference_rh_percent", "condensation_observed_y_n", "notes"], exportFormat: "csv" },
    { id: "log_soil_dry_wet", title: "Soil dry/wet log", sensorType: "soil_moisture", fileBaseName: "soil_dry_wet_log", fields: ["timestamp", "raw_adc", "averaged_adc", "category", "soil_description", "state_dry_moist_wet", "notes"], exportFormat: "csv" },
    { id: "log_soil_type_variation", title: "Soil type variation log", sensorType: "soil_moisture", fileBaseName: "soil_type_variation_log", fields: ["timestamp", "soil_type", "raw_adc", "category", "water_state", "notes"], exportFormat: "csv" },
    { id: "log_light_saturation", title: "Light saturation log", sensorType: "light", fileBaseName: "light_saturation_log", fields: ["timestamp", "condition_shade_bright_sun", "raw_value", "saturated_y_n", "notes"], exportFormat: "csv" },
    { id: "log_wifi_rssi", title: "Wi-Fi RSSI log", sensorType: "wifi_rssi", fileBaseName: "wifi_rssi_log", fields: ["timestamp", "location", "rssi_dbm", "connected_y_n", "reconnect_seconds", "notes"], exportFormat: "csv" },
    { id: "log_reboot_stability", title: "Reboot stability log", sensorType: "power_reboot", fileBaseName: "reboot_stability_log", fields: ["timestamp", "uptime_seconds", "boot_count", "reboot_reason", "event", "notes"], exportFormat: "csv" },
  ];
}

export function buildDefaultPlausibilityRanges(): PlausibilityRange[] {
  return [
    { id: "plaus_temp", signal: "temperature_c", sensorType: "temperature", unit: "°C", minPlausible: -20, maxPlausible: 60, warnLow: 0, warnHigh: 45, maxRateOfChangePerMin: 5, missingDataBehavior: "Mark sensor_error; show last value as stale, not current.", fallbackBehavior: "Show unknown rather than a guess.", notes: "Broad greenhouse range — seasonal extremes are possible." },
    { id: "plaus_hum", signal: "humidity_percent", sensorType: "humidity", unit: "%RH", minPlausible: 0, maxPlausible: 100, warnLow: 20, warnHigh: 95, maxRateOfChangePerMin: 20, missingDataBehavior: "Mark unknown; do not display a stale value as current.", fallbackBehavior: "Show unknown.", notes: "Sustained ~100% may be condensation, not a fault." },
    { id: "plaus_soil", signal: "soil_moisture_raw", sensorType: "soil_moisture", unit: "ADC", minPlausible: 0, maxPlausible: 4095, warnLow: 100, warnHigh: 4000, maxRateOfChangePerMin: 2000, missingDataBehavior: "Mark unknown/disconnected on an open/implausible read.", fallbackBehavior: "Show unknown; prompt a probe check.", notes: "Raw ADC — categories, not scientific water content." },
    { id: "plaus_light", signal: "light_level_raw", sensorType: "light", unit: "raw", minPlausible: 0, maxPlausible: 65535, warnLow: 0, warnHigh: 60000, maxRateOfChangePerMin: 65535, missingDataBehavior: "Omit or mark estimated when unavailable.", fallbackBehavior: "Do not base guidance on missing light.", notes: "Context only — no PAR/PPFD claim; saturation likely in direct sun." },
    { id: "plaus_rssi", signal: "signal_strength", sensorType: "wifi_rssi", unit: "dBm", minPlausible: -100, maxPlausible: -20, warnLow: -80, warnHigh: -20, maxRateOfChangePerMin: 60, missingDataBehavior: "Mark connectivity unknown.", fallbackBehavior: "Assume possible gaps; buffer/retry.", notes: "Below ~-80 dBm is a weak, gap-prone link." },
  ];
}

export function buildDefaultTrustStates(): SensorTrustState[] {
  return SENSOR_TYPES.map((sensorType) => ({ sensorType, readiness: "uncalibrated" as const, calibrationStatus: "uncalibrated" as const, notes: "" }));
}
