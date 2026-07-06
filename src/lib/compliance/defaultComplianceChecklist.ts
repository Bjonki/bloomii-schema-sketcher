import type {
  ComplianceArea,
  ComplianceChecklistItem,
  ComplianceRisk,
} from "./complianceTypes";

/**
 * Default Bloomii hardware compliance pre-check content.
 *
 * Target product (Rev 0.1): USB-powered low-voltage greenhouse device, ESP32-class
 * Wi-Fi/BLE module, temp/humidity + light sensors, wired soil probe, no mains
 * switching, no automation, no battery-first architecture. Everything below is
 * awareness-level pre-check content — NOT certification or legal advice.
 */

function area(a: Omit<ComplianceArea, "requiredEvidence" | "linkedHardwareFeatures" | "linkedRisks" | "advisorRoles" | "advisorQuestions" | "notes"> & Partial<Pick<ComplianceArea, "requiredEvidence" | "linkedHardwareFeatures" | "linkedRisks" | "advisorRoles" | "advisorQuestions" | "notes">>): ComplianceArea {
  return {
    requiredEvidence: [],
    linkedHardwareFeatures: [],
    linkedRisks: [],
    advisorRoles: [],
    advisorQuestions: [],
    notes: "",
    ...a,
  };
}

export function buildDefaultComplianceAreas(): ComplianceArea[] {
  return [
    area({
      id: "cmp_ce",
      name: "CE marking awareness",
      region: "eu",
      relevance: "relevant_later",
      status: "awareness_only",
      description: "A commercial electronic product sold in the EU generally needs a CE conformity assessment across the applicable directives.",
      whyItMatters: "CE marking is a legal precondition for placing many electronic products on the EU market. It is a self-declaration backed by evidence, not a rubber stamp.",
      currentScopeNotes: "Pilot/internal prototypes may be handled differently from products placed on the market, but do NOT assume an exemption for public sale. Treat CE as relevant before any commercial launch.",
      requiredEvidence: ["List of applicable directives", "Technical file / documentation", "EU Declaration of Conformity (later)"],
      linkedHardwareFeatures: ["USB-powered device", "ESP32-class Wi-Fi/BLE", "Sensors"],
      advisorRoles: ["electronics_compliance", "legal_regulatory"],
      advisorQuestions: ["Which directives apply to a USB-powered Wi-Fi consumer greenhouse device sold in the EU?", "What does a minimal CE technical file look like for a product like this?"],
    }),
    area({
      id: "cmp_red",
      name: "RED — Radio Equipment Directive",
      region: "eu",
      relevance: "relevant_later",
      status: "advisor_needed",
      description: "A Wi-Fi/BLE product falls under EU radio equipment rules. Using a pre-certified module helps but does not remove product-level obligations.",
      whyItMatters: "The ESP32-class module transmits radio. Antenna integration, layout and end-product testing all affect radio compliance even with a modular approval.",
      currentScopeNotes: "Confirm the exact module part and its modular certification. Product-level obligations (antenna, integration notes, sometimes retest) still apply.",
      requiredEvidence: ["Selected module part number", "Module certification documents", "Antenna / layout integration notes", "Integrator / modular-approval conditions"],
      linkedHardwareFeatures: ["ESP32-class Wi-Fi/BLE module", "PCB antenna / antenna keepout"],
      advisorRoles: ["rf_radio", "electronics_compliance"],
      advisorQuestions: ["What documentation is needed for the selected ESP32 module to rely on its modular approval?", "What antenna and layout restrictions must be followed to keep the module's certification valid?", "Does our integration trigger any product-level radio retesting?"],
    }),
    area({
      id: "cmp_rohs",
      name: "RoHS — restricted substances",
      region: "eu",
      relevance: "relevant_later",
      status: "not_started",
      description: "Restriction of Hazardous Substances applies to component and material composition for commercial electronic products.",
      whyItMatters: "Non-compliant components can block commercial sale. RoHS status is usually available from suppliers and should be captured in the BOM.",
      currentScopeNotes: "Start collecting RoHS status per BOM line now — it is cheap during part selection and expensive to retrofit.",
      requiredEvidence: ["Per-BOM-line RoHS status", "Supplier declarations"],
      linkedHardwareFeatures: ["All electronic components", "PCB / solder"],
      advisorRoles: ["electronics_compliance", "manufacturing"],
      advisorQuestions: ["Can each supplier provide RoHS status or declarations for their parts?", "Are any candidate parts known to be non-RoHS?"],
    }),
    area({
      id: "cmp_weee",
      name: "WEEE — electronic waste",
      region: "eu",
      relevance: "relevant_later",
      status: "not_started",
      description: "Waste Electrical and Electronic Equipment obligations may apply to producers placing electronics on the EU market.",
      whyItMatters: "Producer registration, marking and take-back obligations can apply once you sell commercially in a market.",
      currentScopeNotes: "Not a prototype blocker, but becomes relevant at commercial launch per market. Track as a later obligation.",
      requiredEvidence: ["Producer registration status (per market)", "WEEE marking plan"],
      linkedHardwareFeatures: ["Whole device as electronic equipment"],
      advisorRoles: ["legal_regulatory"],
      advisorQuestions: ["When does producer registration become necessary for our sales volume and markets?", "Which markets require WEEE registration before first sale?"],
    }),
    area({
      id: "cmp_emc",
      name: "EMC — electromagnetic compatibility",
      region: "eu",
      relevance: "relevant_later",
      status: "not_started",
      description: "Emissions and immunity behaviour of the whole product — Wi-Fi module, regulator, cables and enclosure all contribute.",
      whyItMatters: "EMC is tested at the product level. Cable routing (USB, soil probe) and the regulator can dominate results.",
      currentScopeNotes: "Design for EMC early (decoupling, layout, cable strategy). Formal testing is a pilot/commercial-stage activity.",
      requiredEvidence: ["EMC pre-scan / test report (later)", "Cable and grounding strategy notes"],
      linkedHardwareFeatures: ["ESP32-class module", "3.3V regulator", "USB cable", "Wired soil probe cable"],
      advisorRoles: ["electronics_compliance", "rf_radio"],
      advisorQuestions: ["Does the USB cable or soil-probe cable meaningfully affect EMC testing, and how should they be specified?", "What low-cost EMC pre-scan is worth doing before formal testing?"],
    }),
    area({
      id: "cmp_lv_power",
      name: "Low-voltage / power safety",
      region: "eu",
      relevance: "relevant_now",
      status: "awareness_only",
      description: "The device is USB low-voltage with no mains voltage inside the product, which reduces safety scope. Any supplied power adapter has its own compliance.",
      whyItMatters: "Staying USB low-voltage keeps the product out of mains-safety scope, but if Bloomii supplies an adapter, that adapter must itself be compliant.",
      currentScopeNotes: "No mains switching or mains voltage in the product. Decide whether Bloomii supplies an adapter or a USB cable only — this changes the compliance surface.",
      requiredEvidence: ["Power input decision (adapter vs cable only)", "Adapter compliance docs (if supplied)"],
      linkedHardwareFeatures: ["USB power input", "3.3V regulator"],
      advisorRoles: ["electronics_compliance"],
      advisorQuestions: ["Should Bloomii supply a power adapter or a USB cable only?", "If we supply an adapter, what compliance documentation must the adapter carry?"],
    }),
    area({
      id: "cmp_battery",
      name: "Battery safety (future variants)",
      region: "global_future",
      relevance: "not_relevant_current_scope",
      status: "not_applicable",
      description: "Not relevant to Rev 0.1 (no battery-first architecture). Becomes immediately relevant if a battery or charger is added.",
      whyItMatters: "Batteries and chargers add safety, transport/shipping, enclosure and certification complexity, and change the compliance profile substantially.",
      currentScopeNotes: "Rev 0.1 is USB-powered, not battery-first. If a battery/charger block is added, escalate this area to relevant_now immediately.",
      requiredEvidence: ["Cell datasheet + protection strategy (if battery added)", "Charger IC compliance", "Shipping / transport classification"],
      linkedHardwareFeatures: ["(Future) battery / charger accessory"],
      advisorRoles: ["electronics_compliance", "legal_regulatory", "manufacturing"],
      advisorQuestions: ["If a battery is added later, what safety, shipping and certification steps are triggered?", "What charger topology minimises compliance and safety risk?"],
      notes: "WARNING: adding a battery charger block makes this area's relevance immediate.",
    }),
    area({
      id: "cmp_enclosure_ip",
      name: "Enclosure / IP claims",
      region: "eu",
      relevance: "relevant_later",
      status: "not_started",
      description: "Ingress protection claims (e.g. IP54/IP65) must be tested before being claimed. Prototypes should limit language to 'splash-resistant' at most.",
      whyItMatters: "Claiming an IP rating without a test is a false claim and a warranty/regulatory risk. Greenhouse humidity makes ingress a real concern.",
      currentScopeNotes: "Do NOT claim an IP rating unless tested. A prototype may describe itself as practically splash-resistant only if carefully limited and honest.",
      requiredEvidence: ["Ingress test report (before any IP claim)", "Enclosure sealing design notes"],
      linkedHardwareFeatures: ["Enclosure", "USB opening", "Soil-probe cable exit", "Sensor vents"],
      linkedRisks: ["cmpr_ip_claim"],
      advisorRoles: ["industrial_designer", "electronics_compliance"],
      advisorQuestions: ["What level of ingress protection can be honestly claimed at pilot vs commercial stage?", "What sealing approach around the USB and soil-cable openings is realistic for greenhouse humidity?"],
    }),
    area({
      id: "cmp_labeling",
      name: "Labeling",
      region: "eu",
      relevance: "relevant_later",
      status: "not_started",
      description: "Devices need identity and, later, regulatory markings. Pilot units need at least a device ID and revision; commercial units need full marks.",
      whyItMatters: "Labels carry device ID, revision, power rating and regulatory marks. Missing labels block traceability and later compliance.",
      currentScopeNotes: "Pilot: device ID + revision + basic power rating. Commercial: add regulatory marks (CE, WEEE, importer info) once assessments are done.",
      requiredEvidence: ["Pilot label content plan", "Commercial label content plan", "Regulatory marks list (later)"],
      linkedHardwareFeatures: ["Enclosure label area", "Device identity / registry"],
      advisorRoles: ["industrial_designer", "legal_regulatory"],
      advisorQuestions: ["What must appear on the label for pilot units vs commercial units?", "Where on the enclosure should the label live for durability in a greenhouse?"],
    }),
    area({
      id: "cmp_user_manual",
      name: "User manual warnings",
      region: "global_future",
      relevance: "relevant_now",
      status: "awareness_only",
      description: "Clear, conservative user limitations and warnings are needed even for pilot units so users do not misuse the device.",
      whyItMatters: "Good warnings reduce misuse, damage and liability, and set correct expectations (guidance, not automation; not a safety device).",
      currentScopeNotes: "Draft conservative warnings now for pilot: USB power only, no submersion, greenhouse Wi-Fi required, soil probe is local-area only, not automation, not a safety device, keep away from direct water spray unless the design supports it.",
      requiredEvidence: ["Pilot user warning notes (drafted)", "User manual (later)"],
      linkedHardwareFeatures: ["USB power", "Wired soil probe", "Wi-Fi dependency", "Enclosure water exposure"],
      advisorRoles: ["industrial_designer", "legal_regulatory"],
      advisorQuestions: ["Are the drafted pilot warnings sufficient and accurate for a greenhouse USB device?"],
    }),
    area({
      id: "cmp_env_materials",
      name: "Environmental / materials",
      region: "global_future",
      relevance: "relevant_later",
      status: "not_started",
      description: "UV exposure, plastic choice, packaging and electronics disposal considerations for a greenhouse product.",
      whyItMatters: "Greenhouse UV and heat degrade materials; packaging and disposal have environmental obligations at commercial scale.",
      currentScopeNotes: "Select UV/heat-tolerant enclosure material for pilot; treat packaging and disposal as commercial-stage items.",
      requiredEvidence: ["Enclosure material selection + UV/heat rationale", "Packaging plan (later)"],
      linkedHardwareFeatures: ["Enclosure material", "Packaging"],
      advisorRoles: ["industrial_designer", "manufacturing"],
      advisorQuestions: ["What enclosure material tolerates greenhouse UV and heat over the intended lifetime?"],
    }),
    area({
      id: "cmp_data_privacy",
      name: "Data / privacy — hardware-adjacent only",
      region: "eu",
      relevance: "needs_advisor",
      status: "awareness_only",
      description: "Only the hardware-adjacent slice: device identity and telemetry fields that connect to the backend. Full privacy compliance belongs elsewhere.",
      whyItMatters: "Device IDs and telemetry fields are the hardware's contribution to privacy scope; they should be documented even though full privacy is out of hardware scope.",
      currentScopeNotes: "Document device identity and telemetry fields here. Full data-protection compliance (consent, storage, DSRs) is a separate, non-hardware concern.",
      requiredEvidence: ["Device identity scheme", "Telemetry field inventory (link to telemetry contract)"],
      linkedHardwareFeatures: ["Device ID / registry", "Telemetry contract fields"],
      advisorRoles: ["legal_regulatory"],
      advisorQuestions: ["Which device identity and telemetry fields have privacy implications that the hardware team must document?"],
    }),
  ];
}

function item(a: Omit<ComplianceChecklistItem, "evidence" | "relatedArtifacts" | "notes"> & Partial<Pick<ComplianceChecklistItem, "evidence" | "relatedArtifacts" | "notes">>): ComplianceChecklistItem {
  return { evidence: "", relatedArtifacts: [], notes: "", ...a };
}

export function buildDefaultComplianceChecklist(): ComplianceChecklistItem[] {
  return [
    // CE
    item({ id: "cmpc_ce_directives", areaId: "cmp_ce", title: "Identify applicable EU directives", description: "List the directives likely to apply to a USB-powered Wi-Fi greenhouse device (e.g. RED, EMC, RoHS, WEEE).", priority: "must_before_commercial", status: "open" }),
    item({ id: "cmpc_ce_techfile", areaId: "cmp_ce", title: "Outline a technical file structure", description: "Sketch the folder of evidence a CE technical file would need.", priority: "should_before_pilot", status: "open" }),
    // RED
    item({ id: "cmpc_red_module", areaId: "cmp_red", title: "Capture selected module part + certification", description: "Record the exact ESP32-class module part number and its modular certification references.", priority: "must_before_commercial", status: "open", relatedArtifacts: ["Component Mapping"] }),
    item({ id: "cmpc_red_antenna", areaId: "cmp_red", title: "Document antenna / layout integration rules", description: "Record antenna keepout and layout conditions required to keep the module's approval valid.", priority: "should_before_pilot", status: "open", relatedArtifacts: ["PCB Constraints"] }),
    // RoHS
    item({ id: "cmpc_rohs_bom", areaId: "cmp_rohs", title: "Collect RoHS status per BOM line", description: "Add a RoHS status column/flag to component selection and fill it during part selection.", priority: "must_before_commercial", status: "open", relatedArtifacts: ["Component Mapping", "BOM"] }),
    // WEEE
    item({ id: "cmpc_weee_registration", areaId: "cmp_weee", title: "Note WEEE registration triggers", description: "Record when producer registration becomes necessary per target market.", priority: "future", status: "open" }),
    // EMC
    item({ id: "cmpc_emc_cables", areaId: "cmp_emc", title: "Define cable / grounding strategy", description: "Decide how USB and soil-probe cables are specified and grounded for EMC.", priority: "should_before_pilot", status: "open", relatedArtifacts: ["PCB Constraints"] }),
    item({ id: "cmpc_emc_prescan", areaId: "cmp_emc", title: "Plan an EMC pre-scan (later)", description: "Identify a low-cost EMC pre-scan before formal testing.", priority: "future", status: "open" }),
    // LV / power
    item({ id: "cmpc_lv_adapter", areaId: "cmp_lv_power", title: "Decide adapter vs USB-cable-only", description: "Decide whether Bloomii supplies a power adapter or a USB cable only.", priority: "should_before_pilot", status: "open", relatedArtifacts: ["Decisions"] }),
    item({ id: "cmpc_lv_adapter_docs", areaId: "cmp_lv_power", title: "Collect adapter compliance docs (if supplied)", description: "If an adapter is supplied, capture its safety/compliance documentation.", priority: "must_before_commercial", status: "open" }),
    // Battery (future)
    item({ id: "cmpc_batt_gate", areaId: "cmp_battery", title: "Gate: re-open battery compliance if a charger is added", description: "If a battery/charger block is added, immediately move battery safety to relevant_now and open safety/shipping tasks.", priority: "awareness", status: "not_applicable" }),
    // Enclosure / IP
    item({ id: "cmpc_ip_no_claim", areaId: "cmp_enclosure_ip", title: "Do not claim an untested IP rating", description: "Ensure no marketing or docs claim an IP rating without a test report.", priority: "must_before_commercial", status: "open", relatedArtifacts: ["Enclosure / Mechanical"] }),
    item({ id: "cmpc_ip_sealing", areaId: "cmp_enclosure_ip", title: "Document sealing approach at openings", description: "Note sealing strategy around USB and soil-cable openings for greenhouse humidity.", priority: "should_before_pilot", status: "open", relatedArtifacts: ["Enclosure / Mechanical"] }),
    // Labeling
    item({ id: "cmpc_label_pilot", areaId: "cmp_labeling", title: "Define pilot label content", description: "Device ID, revision and basic power rating for pilot units.", priority: "should_before_pilot", status: "open" }),
    item({ id: "cmpc_label_commercial", areaId: "cmp_labeling", title: "Define commercial label content", description: "Add regulatory marks and importer info once assessments exist.", priority: "must_before_commercial", status: "open" }),
    // User manual
    item({ id: "cmpc_user_warnings", areaId: "cmp_user_manual", title: "Draft conservative pilot warning notes", description: "USB only, no submersion, greenhouse Wi-Fi required, local-area soil probe, not automation, not a safety device.", priority: "should_before_pilot", status: "open" }),
    // Environmental
    item({ id: "cmpc_env_material", areaId: "cmp_env_materials", title: "Select UV/heat-tolerant enclosure material", description: "Choose a material rationale suited to greenhouse UV and heat.", priority: "should_before_pilot", status: "open", relatedArtifacts: ["Enclosure / Mechanical"] }),
    // Data / privacy
    item({ id: "cmpc_data_identity", areaId: "cmp_data_privacy", title: "Document device identity + telemetry fields", description: "Record the device identity scheme and telemetry fields with privacy implications.", priority: "awareness", status: "open", relatedArtifacts: ["Telemetry Contract"] }),
  ];
}

export function buildDefaultComplianceRisks(): ComplianceRisk[] {
  return [
    {
      id: "cmpr_ip_claim",
      title: "Over-claiming ingress protection",
      description: "Claiming an IP rating (e.g. IP65) without a test report would be a false claim and a warranty/regulatory risk, especially given greenhouse humidity.",
      severity: "high",
      relatedAreaIds: ["cmp_enclosure_ip"],
      relatedBlockIds: [],
      mitigation: "Limit language to 'practical splash-resistant' until a real ingress test is done; only claim a rated IP level with evidence.",
      advisorQuestion: "What ingress claim is defensible at pilot vs commercial stage for this enclosure?",
      status: "open",
    },
    {
      id: "cmpr_radio_docs",
      title: "Relying on module approval without integration evidence",
      description: "Assuming the ESP32 module's modular approval covers the end product without following its integration conditions could invalidate the radio compliance basis.",
      severity: "high",
      relatedAreaIds: ["cmp_red", "cmp_emc"],
      relatedBlockIds: [],
      mitigation: "Capture the module part number, its certification, and the antenna/layout integration conditions; confirm with an RF advisor whether retest is needed.",
      advisorQuestion: "Do our antenna and layout choices keep the module's modular approval valid, or is product-level radio testing required?",
      status: "advisor_needed",
    },
    {
      id: "cmpr_battery_scope",
      title: "Battery/charger silently expanding compliance scope",
      description: "Adding a battery or charger accessory would immediately add safety, shipping and certification obligations that Rev 0.1 does not have.",
      severity: "medium",
      relatedAreaIds: ["cmp_battery"],
      relatedBlockIds: [],
      mitigation: "Treat any battery/charger addition as a compliance-affecting change: re-open the battery area and add safety/shipping tasks before proceeding.",
      advisorQuestion: "If we add a battery accessory, what is the minimum compliant safety and shipping approach?",
      status: "open",
    },
    {
      id: "cmpr_no_precheck",
      title: "Reaching pilot without any compliance awareness",
      description: "Preparing pilot/commercial hardware without having considered radio, RoHS, EMC and labeling early makes later compliance far more expensive.",
      severity: "medium",
      relatedAreaIds: ["cmp_ce", "cmp_red", "cmp_rohs", "cmp_emc", "cmp_labeling"],
      relatedBlockIds: [],
      mitigation: "Keep this pre-check current and hand it to advisors early; capture evidence during design rather than retrofitting it.",
      advisorQuestion: "Given our timeline, which compliance activities must start now to avoid blocking a commercial launch?",
      status: "open",
    },
  ];
}
