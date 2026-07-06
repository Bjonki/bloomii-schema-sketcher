import type {
  EnclosureConcept,
  MechanicalCategory,
  MechanicalConstraint,
  MechanicalPriority,
  MechanicalRisk,
  MechanicalSeverity,
  MechanicalStatus,
} from "./mechanicalTypes";

/**
 * Default Bloomii enclosure concept + mechanical constraints + risks.
 *
 * Built from the Bloomii MVP architecture and greenhouse environment. Every
 * item is a review-stage assumption pre-linked to real block / PCB-constraint
 * ids so coverage + handoff work out of the box.
 */

export function buildDefaultEnclosureConcept(): EnclosureConcept {
  return {
    id: "enc_bloomii_mvp",
    name: "Bloomii Greenhouse MVP Enclosure",
    conceptStage: "3d_printed_prototype",
    mountingStyle: "unknown",
    materialAssumption: "3D-printed PETG/ASA for prototype; UV-tolerant material for pilot (to be selected).",
    ipTarget: "practical_splash_resistant",
    dimensions: { widthMm: 80, heightMm: 60, depthMm: 30 },
    boardMounting: "PCB on standoffs; sensor sub-zone vented and separated from MCU/regulator heat.",
    usbSide: "bottom",
    soilCableExitSide: "bottom",
    antennaSide: "top",
    sensorExposureSide: "front",
    debugAccessSide: "back",
    debugAccessPlan: "UART/programming pads reachable via a removable cover or an internal header during pilot.",
    labelLocation: "Back or bottom face — humidity-resistant QR + device id.",
    serviceabilityNotes: "Founder/pilot user can open the enclosure and replace the soil probe without destroying it.",
    notes: "Core trade-off: moisture protection vs airflow for accurate temp/RH sensing.",
  };
}

type ConstraintInput = {
  id: string;
  title: string;
  category: MechanicalCategory;
  priority: MechanicalPriority;
  severity?: MechanicalSeverity;
  description: string;
  rationale: string;
  guidance: string[];
  verification: string[];
  blocks?: string[];
  components?: string[];
  pcb?: string[];
  tests?: string[];
  status?: MechanicalStatus;
};

function constraint(input: ConstraintInput): MechanicalConstraint {
  return {
    id: input.id,
    title: input.title,
    category: input.category,
    priority: input.priority,
    severity: input.severity ?? (input.priority === "must" ? "warning" : "info"),
    relatedBlockIds: input.blocks ?? [],
    relatedComponentIds: input.components ?? [],
    relatedPcbConstraintIds: input.pcb ?? [],
    relatedFmeaItemIds: [],
    relatedTestCaseIds: input.tests ?? [],
    description: input.description,
    rationale: input.rationale,
    designGuidance: input.guidance,
    verificationMethod: input.verification,
    status: input.status ?? "open",
    notes: "",
  };
}

export function buildDefaultMechanicalConstraints(): MechanicalConstraint[] {
  return [
    constraint({
      id: "mech_temp_airflow",
      title: "Temp/RH airflow zone",
      category: "temp_humidity_airflow",
      priority: "must",
      severity: "critical",
      description: "The temp/RH sensor must be exposed to representative greenhouse air.",
      rationale: "A sealed pocket or nearby heat biases readings and triggers false alerts.",
      guidance: ["Avoid a sealed, stagnant air pocket", "Keep away from MCU/regulator heat", "Avoid direct-sun bias where possible", "Use a vented sensor area or a separated sensor zone"],
      verification: ["Enclosure airflow test", "Reference comparison"],
      blocks: ["temp_humidity", "sensor_zone_note", "enclosure_notes"],
      pcb: ["pcb_temp_airflow", "pcb_temp_heat"],
      tests: ["tc_e_airflow", "tc_e_temp_bias"],
    }),
    constraint({
      id: "mech_temp_splash",
      title: "Temp/RH splash & condensation protection",
      category: "splash_protection",
      priority: "must",
      severity: "warning",
      description: "Protect the temp/RH sensor from direct splashes and dripping condensation.",
      rationale: "Water on the sensing surface causes wrong readings or permanent damage.",
      guidance: ["Protect from direct splashes and dripping condensation", "Consider vent geometry, a membrane, or a sheltered opening", "Do not coat the sensing surface"],
      verification: ["Overnight humidity test", "Condensation observation"],
      blocks: ["temp_humidity"],
      pcb: ["pcb_temp_airflow"],
      tests: ["tc_e_condensation", "tc_g_humidity"],
    }),
    constraint({
      id: "mech_light_window",
      title: "Light sensor window / exposure",
      category: "light_window",
      priority: "should",
      description: "The light sensor needs an optical path / window / aperture.",
      rationale: "Shadows or a blocked window make the light reading meaningless.",
      guidance: ["Provide an optical path / window / aperture", "Avoid shadows from the enclosure/mounting/cable", "Design for dirt / water-droplet risk on the window"],
      verification: ["Sun / shade / direct-sun test"],
      blocks: ["light_sensor", "sensor_zone_note"],
      pcb: ["pcb_light_optical"],
      tests: ["tc_e_light_window", "tc_m_light"],
    }),
    constraint({
      id: "mech_antenna_clearance",
      title: "ESP32 antenna clearance",
      category: "antenna_clearance",
      priority: "must",
      severity: "critical",
      description: "The enclosure material and nearby metal/wet cables must not compromise the antenna.",
      rationale: "Poor RF placement is a headline reliability risk for a remote-monitoring device.",
      guidance: ["Follow the selected module datasheet keepout", "Avoid mounting behind a metal greenhouse frame", "Keep wet cables and metal away from the antenna"],
      verification: ["Wi-Fi RSSI test in the intended mounting positions"],
      blocks: ["esp32", "antenna_note"],
      pcb: ["pcb_antenna_keepout"],
      tests: ["tc_m_rssi", "tc_g_rssi"],
    }),
    constraint({
      id: "mech_usb_access",
      title: "USB-C access & water path",
      category: "usb_access",
      priority: "should",
      description: "The USB port must be accessible but must not act as a water funnel.",
      rationale: "A poorly-oriented USB opening channels condensation into the electronics.",
      guidance: ["Orient the opening downward/side, not upward", "Provide strain relief or a mounting approach", "Keep the opening from channelling water inward"],
      verification: ["Mechanical review", "USB water-ingress inspection"],
      blocks: ["usb_power", "enclosure_notes"],
      pcb: ["pcb_usbc_water", "pcb_usbc_mechanical"],
      tests: ["tc_e_usb_water"],
    }),
    constraint({
      id: "mech_soil_cable_exit",
      title: "Soil cable exit & strain relief",
      category: "strain_relief",
      priority: "must",
      severity: "warning",
      description: "The soil probe cable exits near the connector with strain relief.",
      rationale: "Cable tugging stresses the connector/PCB and can open a water path.",
      guidance: ["Exit the cable near the connector", "Add strain relief to prevent PCB/connector stress", "Avoid a water path along the cable into the enclosure"],
      verification: ["Cable pull test", "Wet handling inspection"],
      blocks: ["soil_connector"],
      pcb: ["pcb_soil_connector_edge"],
      tests: ["tc_e_strain"],
    }),
    constraint({
      id: "mech_soil_service",
      title: "Soil connector serviceability",
      category: "serviceability",
      priority: "should",
      description: "A pilot user/founder can replace the probe without destroying the enclosure.",
      rationale: "Probes are the most-abused part; field replacement must be simple.",
      guidance: ["Make the connector reachable for replacement", "Protect the connector from dirt/water when mated"],
      verification: ["Probe replacement test"],
      blocks: ["soil_connector"],
      tests: ["tc_r_probe_swap"],
    }),
    constraint({
      id: "mech_debug_access",
      title: "Debug access after assembly",
      category: "debug_access",
      priority: "must",
      severity: "warning",
      description: "UART/programming access remains reachable after the enclosure is assembled.",
      rationale: "Pilot units must be re-flashable and debuggable without cutting the case.",
      guidance: ["Keep programming/UART pads reachable, or provide a removable cover", "Consider an internal header accessible on opening"],
      verification: ["Flashing test with the enclosure assembled"],
      blocks: ["debug_header", "test_points"],
      pcb: ["pcb_debug_access"],
      tests: ["tc_e_debug_access"],
    }),
    constraint({
      id: "mech_button_access",
      title: "Button access",
      category: "button_access",
      priority: "should",
      description: "The reset/pair button is accessible but not easily pressed by accident.",
      rationale: "An exposed button gets bumped; a buried one is unusable.",
      guidance: ["Make it usable through the enclosure", "Protect from accidental presses", "Protect from moisture ingress"],
      verification: ["Usability / mechanical test"],
      blocks: ["button"],
      tests: ["tc_e_button_access"],
    }),
    constraint({
      id: "mech_led_visibility",
      title: "LED visibility",
      category: "led_visibility",
      priority: "should",
      description: "The status LED is visible enough for setup/troubleshooting.",
      rationale: "The LED is the primary local status channel during setup.",
      guidance: ["Visible for setup/troubleshooting", "Not overly bright/distracting", "Visible in greenhouse light if needed (light pipe/window)"],
      verification: ["Setup test"],
      blocks: ["status_led"],
    }),
    constraint({
      id: "mech_qr_label",
      title: "QR / device-label area",
      category: "qr_label",
      priority: "should",
      description: "A humidity-resistant label area for the QR + device id, readable at setup.",
      rationale: "Device identity + registry depend on a durable, readable label.",
      guidance: ["Use a humidity-resistant label", "Keep it readable during setup", "Avoid a spot where dirt/water destroys readability"],
      verification: ["Setup / registry test"],
      blocks: ["enclosure_notes"],
      pcb: ["pcb_device_label"],
      tests: ["tc_r_label"],
    }),
    constraint({
      id: "mech_mounting",
      title: "Mounting holes / standoffs",
      category: "mounting",
      priority: "should",
      description: "PCB standoffs align to the enclosure without stressing sensitive areas.",
      rationale: "Mounting near the antenna or connectors causes RF or mechanical problems.",
      guidance: ["Align PCB standoffs to the enclosure", "Avoid the antenna keepout", "Avoid stress near USB/connectors"],
      verification: ["Mechanical fit check"],
      blocks: ["enclosure_notes"],
      pcb: ["pcb_mounting_holes"],
    }),
    constraint({
      id: "mech_condensation_path",
      title: "Condensation path",
      category: "condensation_path",
      priority: "must",
      severity: "warning",
      description: "Identify where condensation collects/drips and keep it away from sensitive parts.",
      rationale: "Condensation routed onto connectors/regulator causes corrosion and faults.",
      guidance: ["Identify where condensation can collect/drip", "Avoid routing water toward USB, the soil connector, the debug header, or the regulator"],
      verification: ["Condensation observation"],
      blocks: ["enclosure_notes", "regulator"],
      tests: ["tc_e_condensation"],
    }),
    constraint({
      id: "mech_material_uv",
      title: "Material / UV consideration",
      category: "material_uv",
      priority: "should",
      description: "Greenhouse sunlight/heat may degrade the enclosure material over time.",
      rationale: "A 3D-printed prototype may not survive a full season of UV/heat.",
      guidance: ["A 3D-printed prototype is acceptable for early testing", "Monitor UV/heat degradation and pick a UV-tolerant pilot material"],
      verification: ["Pilot observation"],
      blocks: ["enclosure_notes"],
      status: "prototype_test_required",
    }),
    constraint({
      id: "mech_seasonal_storage",
      title: "Seasonal storage",
      category: "seasonal_storage",
      priority: "could",
      description: "The device may be removed/stored outside the growing season.",
      rationale: "Repeated install/removal stresses the cable and connector.",
      guidance: ["Design connector/cable handling for repeated install/removal", "Consider a safe stored state"],
      verification: ["Handling review"],
      blocks: ["soil_connector"],
    }),
  ];
}

export function buildDefaultMechanicalRisks(): MechanicalRisk[] {
  return [
    { id: "mrisk_airflow", title: "Enclosure blocks airflow", description: "Sealing for moisture traps air, so temp/RH measures the enclosure pocket instead of greenhouse air.", severity: "critical", relatedConstraintIds: ["mech_temp_airflow"], relatedFmeaItemIds: ["fmea_enc_001"], mitigation: "Vented sensor zone; airflow test; mechanical co-design.", testMethod: "Enclosure airflow test", status: "open" },
    { id: "mrisk_sun_bias", title: "Direct sun biases temperature", description: "Sun on the housing heats the sensor and produces false high-temperature alerts.", severity: "warning", relatedConstraintIds: ["mech_temp_airflow"], relatedFmeaItemIds: ["fmea_th_001"], mitigation: "Shaded/vented exposure zone; placement guidance.", testMethod: "Direct-sun test", status: "open" },
    { id: "mrisk_condensation", title: "Condensation damages the sensor", description: "Dripping/pooling condensation reaches the sensor or connectors.", severity: "warning", relatedConstraintIds: ["mech_temp_splash", "mech_condensation_path"], relatedFmeaItemIds: ["fmea_th_002"], mitigation: "Splash protection; condensation drainage path.", testMethod: "Condensation observation", status: "open" },
    { id: "mrisk_cable_strain", title: "Soil cable strain", description: "Cable tugging damages the connector/solder joints and opens a water path.", severity: "warning", relatedConstraintIds: ["mech_soil_cable_exit"], relatedFmeaItemIds: ["fmea_enc_002"], mitigation: "Strain relief; edge placement; pull test.", testMethod: "Cable pull test", status: "open" },
    { id: "mrisk_usb_water", title: "USB water path", description: "A poorly-oriented USB opening channels water toward the electronics.", severity: "warning", relatedConstraintIds: ["mech_usb_access"], relatedFmeaItemIds: ["fmea_pwr_003"], mitigation: "Downward/side USB orientation; sheltered opening.", testMethod: "USB water-ingress inspection", status: "open" },
    { id: "mrisk_antenna_metal", title: "Antenna mounted near metal frame", description: "Mounting behind a metal greenhouse frame kills Wi-Fi reliability.", severity: "critical", relatedConstraintIds: ["mech_antenna_clearance"], relatedFmeaItemIds: ["fmea_rf_002"], mitigation: "Antenna keepout; installation guidance; RSSI test.", testMethod: "Wi-Fi RSSI test in mounting positions", status: "open" },
    { id: "mrisk_debug_inaccessible", title: "Debug inaccessible after assembly", description: "The enclosure covers programming/UART access, so pilot units cannot be re-flashed.", severity: "warning", relatedConstraintIds: ["mech_debug_access"], relatedFmeaItemIds: ["fmea_mfg_001"], mitigation: "Removable cover / reachable pads.", testMethod: "Flashing test with the enclosure assembled", status: "open" },
  ];
}
