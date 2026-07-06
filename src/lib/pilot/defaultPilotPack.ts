import type { Project } from "@/types/schema";
import type {
  ManufacturingFile,
  PilotPack,
  QaStep,
  RequiredInput,
  RiskGate,
  SparePart,
  SupportTopic,
} from "./pilotTypes";
import { BATCH_DEFAULT_SIZE } from "./pilotTypes";

/** The manufacturing file checklist (17 items). */
const MANUFACTURING_FILES: ManufacturingFile[] = [
  ["mf_schematic", "Schematic PDF"],
  ["mf_kicad", "KiCad project / source design files"],
  ["mf_gerbers", "Gerber files"],
  ["mf_drill", "Drill files"],
  ["mf_stackup", "Board stackup note"],
  ["mf_thickness", "PCB thickness"],
  ["mf_copper", "Copper weight"],
  ["mf_soldermask", "Solder mask color"],
  ["mf_finish", "Surface finish"],
  ["mf_bom", "Assembly BOM"],
  ["mf_cpl", "Pick-and-place / CPL"],
  ["mf_assy_drawing", "Assembly drawing"],
  ["mf_assy_notes", "Special assembly notes"],
  ["mf_testpoints", "Test point map"],
  ["mf_prog_header", "Programming header notes"],
  ["mf_enclosure", "Enclosure mechanical drawing or placeholder"],
  ["mf_label", "Label / QR placement note"],
].map(([id, label]) => ({ id, label, provided: false, notes: "" }));

/** Required inputs before a pilot pack is usable. */
const REQUIRED_INPUTS: RequiredInput[] = [
  ["ri_schematic", "Schematic PDF or KiCad file reference"],
  ["ri_gerbers", "PCB Gerbers"],
  ["ri_drill", "Drill files"],
  ["ri_cpl", "Pick-and-place file (if assembled)"],
  ["ri_bom", "BOM with exact part numbers"],
  ["ri_assy", "Assembly drawing"],
  ["ri_firmware", "Firmware binary / source version"],
  ["ri_flashing", "Flashing method"],
  ["ri_labels", "Device ID labels"],
  ["ri_qa", "QA checklist"],
  ["ri_enclosure", "Enclosure files / notes"],
  ["ri_probe", "Probe / cable / connector spec"],
  ["ri_quickstart", "Quick-start guide"],
  ["ri_support", "Support / troubleshooting notes"],
].map(([id, label]) => ({ id, label, provided: false }));

/** The 17-step QA procedure. */
const QA_PROCEDURE: QaStep[] = [
  "Visual inspection",
  "5V / 3.3V power check",
  "Firmware flash success",
  "Serial boot log",
  "I2C sensor detection",
  "Temp/RH reading plausible",
  "Light reading plausible",
  "Soil ADC open/dry/wet check",
  "LED check",
  "Button check",
  "Wi-Fi connect",
  "RSSI logged",
  "Telemetry payload valid",
  "Device ID correct",
  "30-minute soak test",
  "Enclosure assembly check",
  "Final label check",
].map((label, i) => ({ id: `qa_${i + 1}`, label }));

/** Device registry CSV columns. */
const DEVICE_REGISTRY_COLUMNS = [
  "device_id",
  "pcb_revision",
  "firmware_version",
  "assembled_date",
  "flashed_date",
  "assigned_pilot_user",
  "greenhouse_location_code",
  "sensor_probe_id",
  "enclosure_revision",
  "qa_status",
  "notes",
];

const PACKAGING_CONTENTS = [
  "Bloomii main device",
  "Wired soil moisture probe",
  "USB cable / power instructions",
  "Mounting option",
  "Quick-start guide",
  "Device ID / QR label",
  "Support contact / info",
  "Limitations card: one probe measures one area; keep device away from direct water spray; greenhouse Wi-Fi needed; USB power required for pilot; not automation",
  "Return / feedback instructions",
];

const SPARE_PARTS: SparePart[] = [
  { item: "Spare devices", recommendation: "20–30% of active pilot units" },
  { item: "Extra soil probes", recommendation: "Several spares (probes are the most failure-prone part)" },
  { item: "Extra USB cables", recommendation: "A few spares" },
  { item: "Extra power adapters", recommendation: "If supplied to users" },
  { item: "Spare mounting parts", recommendation: "A small set" },
  { item: "Spare labels", recommendation: "Extra device ID / QR labels" },
  { item: "Spare enclosures", recommendation: "A couple for replacements" },
  { item: "Repair tools", recommendation: "Basic screwdriver / connector tools" },
  { item: "Replacement packaging", recommendation: "For returns / reships" },
];

const ASSEMBLY_SECTIONS = [
  "Purpose",
  "Batch size",
  "Board revision",
  "BOM revision",
  "Assembly approach",
  "Pre-assembly checks",
  "Critical components",
  "Orientation-sensitive parts",
  "Connector / mechanical caution",
  "Sensor handling caution",
  "Test point access",
  "Post-assembly inspection",
  "Firmware flashing",
  "QA test",
  "Packaging",
];

const FLASHING_ITEMS = [
  "Firmware version",
  "Board target",
  "Serial adapter / cable",
  "Programming header pinout",
  "Flash command placeholder",
  "Serial monitor speed",
  "Expected boot log",
  "Device ID assignment",
  "QR / label association",
  "Record firmware version in device registry",
];

const SUPPORT_TOPICS: SupportTopic[] = [
  ["sup_setup", "Setup troubleshooting", "Walk the quick-start steps; confirm Wi-Fi + USB power."],
  ["sup_offline", "Device offline", "Check power + Wi-Fi; confirm last received_at; power-cycle."],
  ["sup_weak_wifi", "Weak Wi-Fi", "Move device/router; check RSSI; consider a repeater."],
  ["sup_no_soil", "No soil reading", "Check probe connector + cable; reseat; try a spare probe."],
  ["sup_weird_temp", "Weird temperature reading", "Check for direct sun / trapped heat; relocate for airflow."],
  ["sup_weird_light", "Light reading seems wrong", "Clean the optical window; check for shadow; it is context, not PAR."],
  ["sup_moved_probe", "User moved probe", "Explain one probe measures one spot; re-baseline expectations."],
  ["sup_usb_lost", "USB power lost", "Confirm adapter/cable; device auto-recovers on power return."],
  ["sup_condensation", "Condensation concern", "Check drainage/orientation; wipe; monitor for faults."],
  ["sup_replace", "When to replace device/probe", "Replace probe if readings implausible; device if it won't boot."],
  ["sup_feedback", "What feedback to collect", "Install time, reliability, reading trust, support issues."],
].map(([id, title, guidance]) => ({ id, title, guidance }));

/** Default risk gates (14 stop + 6 caution). Auto ones are evaluated live. */
function riskGates(): RiskGate[] {
  const stop = (id: string, title: string, auto = false): RiskGate => ({ id, title, category: "stop", status: "stop", rationale: "Blocks a pilot build until resolved.", auto, notes: "" });
  const caution = (id: string, title: string): RiskGate => ({ id, title, category: "caution", status: "caution", rationale: "Proceed with eyes open; document.", auto: false, notes: "" });
  return [
    stop("gate_no_schematic_review", "No schematic expert review"),
    stop("gate_no_pcb_review", "No PCB layout expert review"),
    stop("gate_no_exact_bom", "No exact BOM", true),
    stop("gate_no_first_bringup", "No successful first board bring-up", true),
    stop("gate_3v3_unstable", "3.3V rail unstable", true),
    stop("gate_esp32_prog", "ESP32 programming unreliable", true),
    stop("gate_sensors_not_reading", "Sensors not reading", true),
    stop("gate_soil_drywet", "Soil probe cannot distinguish dry/wet", true),
    stop("gate_wifi_failure", "Wi-Fi failure unexplained", true),
    stop("gate_telemetry_invalid", "Telemetry invalid", true),
    stop("gate_enclosure_bias", "Enclosure creates severe temp/RH bias", true),
    stop("gate_unsafe", "Unsafe power/enclosure issue"),
    stop("gate_no_debug", "No debug access", true),
    stop("gate_no_registry", "No device registry"),
    caution("gate_light_confusing", "Light sensor confusing"),
    caution("gate_wifi_weak", "Greenhouse Wi-Fi weak in some cases"),
    caution("gate_soil_varies", "Soil probe varies by soil type but category model works"),
    caution("gate_battery_unresolved", "Battery unresolved but USB pilot accepted"),
    caution("gate_enclosure_not_final", "Enclosure not final but adequate for a controlled pilot"),
    caution("gate_connector_durability", "Connector durability not fully proven"),
  ];
}

/** Build the default pilot manufacturing pack for a project. */
export function buildDefaultPilotPack(project: Project): PilotPack {
  const batchPurpose = "bench_bringup_5_units" as const;
  return {
    id: "bloomii-pilot-pack-v1",
    projectId: project.id,
    revision: project.revision,
    intendedBatchSize: BATCH_DEFAULT_SIZE[batchPurpose],
    batchPurpose,
    readinessStatus: "Pilot readiness, not commercial readiness.",
    requiredInputs: REQUIRED_INPUTS.map((r) => ({ ...r })),
    manufacturingFiles: MANUFACTURING_FILES.map((m) => ({ ...m })),
    bomPack: [],
    assemblyInstructions: [...ASSEMBLY_SECTIONS],
    flashingInstructions: [...FLASHING_ITEMS],
    qaProcedure: QA_PROCEDURE.map((q) => ({ ...q })),
    deviceRegistryPlan: [...DEVICE_REGISTRY_COLUMNS],
    packagingContents: [...PACKAGING_CONTENTS],
    pilotSupportPlan: SUPPORT_TOPICS.map((s) => ({ ...s })),
    sparePartsPlan: SPARE_PARTS.map((s) => ({ ...s })),
    riskGates: riskGates(),
    openIssues: [],
    exportArtifacts: [
      "pilot_manufacturing_pack.md",
      "assembly_instructions.md",
      "qa_checklist.md",
      "device_registry_template.csv",
      "pilot_bom_template.csv",
      "flashing_instructions.md",
      "packaging_contents.md",
      "pilot_risk_gates.md",
      "pilot_support_script.md",
    ],
    notes: "",
  };
}

/** The default "do not manufacture until…" recommendation. */
export const DO_NOT_MANUFACTURE_UNTIL = [
  "Schematic reviewed",
  "PCB layout reviewed",
  "First board bring-up passed",
  "Greenhouse stability test passed",
  "Major enclosure/sensor risks understood",
];
