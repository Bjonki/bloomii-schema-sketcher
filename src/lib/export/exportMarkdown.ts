import type { Project } from "@/types/schema";
import { validateProject, summarizeValidation } from "@/lib/validation";
import { computeReadiness } from "@/lib/readiness";
import type { CopilotActionCard } from "@/lib/copilot";
import type { ComponentLibraryEntry, ComponentMapping } from "@/lib/components";
import { DEFAULT_COMPONENT_LIBRARY, buildComponentMappings, exportComponentMappingSection } from "@/lib/components";
import type { PcbConstraint } from "@/lib/pcb";
import { buildPcbConstraints, exportPcbConstraintsBrief } from "@/lib/pcb";
import type { FirmwareConfig } from "@/lib/firmware";
import { buildDefaultFirmwareConfig, validateFirmware } from "@/lib/firmware";
import type { TelemetryContract } from "@/lib/telemetry";
import { buildDefaultTelemetryContract, exportTelemetryContractBrief } from "@/lib/telemetry";
import type { TestPlan } from "@/lib/testing";
import { buildDefaultTestPlan, exportTestPlanBrief } from "@/lib/testing";
import type { PilotPack } from "@/lib/pilot";
import { buildDefaultPilotPack, exportPilotPackBrief } from "@/lib/pilot";
import { EXPORT_DISCLAIMER } from "./exportTypes";
import { pinMapFlags } from "./exportCsv";

const ICON: Record<string, string> = { critical: "⛔", error: "🔴", warning: "🟠", info: "🔵" };

const KEY_RECOMMENDATIONS = [
  "USB-first for Rev 0.1 (no battery-first design).",
  "ESP32-class module; a pre-certified module is preferred to avoid RF re-certification.",
  "Use an ADC1-capable pin for soil moisture (never ADC2 while Wi-Fi is active).",
  "Add 4.7k I2C pull-ups to 3V3.",
  "Add USB-C CC pull-down resistors (5.1k).",
  "Respect the ESP32 antenna keepout (no copper/metal/cables nearby).",
  "Keep the temp/RH sensor away from regulator/MCU heat; ensure airflow.",
  "Give the light sensor an optical exposure/window (or defer it).",
  "Protect/filter the soil probe signal before the ADC.",
  "No mains voltage anywhere in the MVP.",
  "No automation/actuation in the MVP.",
  "No wireless smart pods in the MVP.",
];

/** Generate the full 24-section Hardware Review Pack. */
export function exportMarkdown(
  project: Project,
  copilotFindings: CopilotActionCard[] = [],
  componentLibrary: ComponentLibraryEntry[] = DEFAULT_COMPONENT_LIBRARY,
  componentMappings?: ComponentMapping[],
  pcbConstraints?: PcbConstraint[],
  firmwareConfig?: FirmwareConfig,
  telemetryContract?: TelemetryContract,
  testPlan?: TestPlan,
  pilotPack?: PilotPack,
): string {
  const results = validateProject(project);
  const counts = summarizeValidation(results);
  const active = project.blocks.filter((b) => b.status !== "excluded");
  const name = (id?: string) => (id ? project.blocks.find((b) => b.id === id)?.name ?? id : "—");
  const netName = (id?: string) => (id ? project.nets.find((n) => n.id === id)?.name ?? id : "");
  const L: string[] = [];

  const table = (headers: string[], rows: string[][]) => {
    L.push(`| ${headers.join(" | ")} |`);
    L.push(`| ${headers.map(() => "---").join(" | ")} |`);
    rows.forEach((r) => L.push(`| ${r.map((c) => (c ?? "").replace(/\|/g, "\\|").replace(/\n/g, " ")).join(" | ")} |`));
    L.push("");
  };
  const cat = (predicate: (b: (typeof active)[number]) => boolean) => active.filter(predicate);

  // Header + metadata
  L.push("# Bloomii MVP Hardware Review Pack", "");
  L.push("**Metadata**", "");
  table(
    ["Field", "Value"],
    [
      ["Project name", project.projectName],
      ["Revision", project.revision],
      ["Generated", new Date().toISOString().slice(0, 16).replace("T", " ")],
      ["Design status", "Architecture sketch (pre-schematic)"],
      ["Product stage", project.lifecycleStage],
    ],
  );

  // Disclaimer
  L.push("> ⚠️ **Disclaimer**", ">", `> ${EXPORT_DISCLAIMER}`, ">", "> This is a schematic architecture sketch and review pack. It is not a final schematic, PCB layout, certified design, or manufacturing-ready file. All electronics, safety, RF, environmental, and compliance aspects require review by qualified professionals.", "");

  // 1. Executive Summary
  L.push("## 1. Executive Summary", "");
  L.push(`Bloomii is a USB-powered ESP32 greenhouse monitor. This pack captures the ${project.revision} architecture for expert review. Automated checks: **${counts.critical} critical · ${counts.error} error · ${counts.warning} warning · ${counts.info} info**.`, "");
  L.push("### Key recommendations", "");
  KEY_RECOMMENDATIONS.forEach((r) => L.push(`- ${r}`));
  L.push("");
  const readiness = computeReadiness(project);
  L.push(`### Rev 0.1 Readiness Score: ${readiness.total}/100`, "", `_${readiness.label}_`, "");
  readiness.categories.forEach((c) => L.push(`- ${c.name}: **${c.score}** — ${c.note}`));
  L.push("");

  // 2. Product Context
  L.push("## 2. Product Context", "", project.productContext, "");
  // 3. Operating Environment
  L.push("## 3. Operating Environment", "", project.operatingEnvironment, "");
  // 4. Design Goals
  L.push("## 4. Design Goals", "");
  project.designGoals.forEach((g) => L.push(`- ${g}`));
  L.push("");
  // 5. MVP Scope
  L.push("## 5. MVP Scope", "");
  table(["Feature", "Status"], active.filter((b) => b.category !== "note").map((b) => [b.name, b.status]));
  // 5b. Rev 0.1 Decisions
  L.push("## 5b. Rev 0.1 Decisions", "");
  if ((project.decisions ?? []).length === 0) {
    L.push("_No decisions recorded._", "");
  } else {
    table(
      ["Decision", "Recommendation", "Status", "Risk", "Smallest test"],
      project.decisions.map((d) => [d.title, d.currentRecommendation, d.status.replace(/_/g, " "), d.riskLevel, d.smallestTest]),
    );
  }
  // 6. Explicit Exclusions
  L.push("## 6. Explicit Exclusions", "");
  project.hardExclusions.forEach((x) => L.push(`- ${x}`));
  L.push("");
  // 7. System Architecture
  L.push("## 7. System Architecture", "");
  table(["Block", "Category", "Zone", "Risk"], active.map((b) => [b.name, b.category, b.zone, b.riskLevel]));
  // 8. Power Architecture
  L.push("## 8. Power Architecture", "");
  if (project.powerRails.length) project.powerRails.forEach((r) => L.push(`- **${r.name}** (${r.voltage}) from ${name(r.sourceBlockId)} → ${r.consumers.map(name).join(", ")}`));
  else L.push("_No power rails defined._");
  L.push("", "Notes: USB-C + CC resistors → input protection → 3.3V regulator sized for ESP32 Wi-Fi peaks (bulk + decoupling caps).", "");
  // 9. MCU and Connectivity Architecture
  L.push("## 9. MCU and Connectivity Architecture", "");
  L.push("- Pre-certified ESP32-class module; Wi-Fi telemetry (RSSI is firmware-only).", "- Antenna keepout respected; EN/IO0 straps correct.", "- Soil ADC on ADC1 only.", "");
  // 10. Sensor Architecture
  L.push("## 10. Sensor Architecture", "");
  table(["Sensor", "Notes"], cat((b) => b.category === "sensor").map((b) => [b.name, b.notes ?? ""]));
  // 11. Soil Probe Architecture
  L.push("## 11. Soil Probe Architecture", "");
  table(["Block", "Notes"], cat((b) => b.id.startsWith("soil") || b.id === "probe_power_switch").map((b) => [b.name, b.notes ?? ""]));
  L.push("Present readings as categories (wet / good / drying / dry), not precise moisture %. Never wire the probe straight to the ADC.", "");
  // 12. User Interaction and Debug
  L.push("## 12. User Interaction and Debug", "");
  table(["Block", "Notes"], cat((b) => ["user_output", "user_input", "debug", "test"].includes(b.category)).map((b) => [b.name, b.notes ?? ""]));
  // 13. Firmware Implications
  L.push("## 13. Firmware Implications", "");
  L.push("- Telemetry + heartbeat; offline/stale handling; sensor read-failure handling.", "- Wi-Fi reconnect + RSSI logging; OTA/flash via debug header.", "- Soil output as categories; button long-press = factory reset.", "");
  // 14. Connection / Net Table
  L.push("## 14. Connection / Net Table", "");
  table(["Net", "Signal", "Voltage", "Source", "Targets", "Notes"], project.nets.map((n) => [n.name, n.signalClass, n.voltage ?? n.protocol ?? "", `${name(n.sourceBlockId)}.${n.sourcePortId}`, n.targetBlockIds.map((t, i) => `${name(t)}.${n.targetPortIds[i]}`).join(", "), n.notes ?? ""]));
  // 15. BOM Draft
  L.push("## 15. BOM Draft", "");
  table(["Ref", "Category", "Candidate", "Alternative", "Qty", "Req", "Risk"], project.bom.map((b) => [b.reference, b.category, b.candidatePart, b.alternativePart ?? "", String(b.quantity), b.required ? "yes" : "opt", b.risk]));
  // 15b. Component Library Mapping
  {
    const mappings = componentMappings ?? buildComponentMappings(project, componentLibrary);
    L.push(exportComponentMappingSection(project, componentLibrary, mappings), "");
  }
  // 16. Firmware Pin Map
  L.push("## 16. Firmware Pin Map", "");
  table(["MCU pin", "Function", "Connected to", "Req", "Constraints / flags"], project.pinMap.map((p) => {
    const flags = pinMapFlags(project, p);
    return [p.mcuPin, p.function, name(p.connectedToBlockId), p.required ? "yes" : "opt", [p.constraints ?? "", flags.length ? `⚠ ${flags.join("; ")}` : ""].filter(Boolean).join(" ")];
  }));
  // 17. Test Point List
  L.push("## 17. Test Point List", "");
  table(["Label", "Signal", "Net", "Location", "Req", "Reason"], project.testPoints.map((t) => [t.label, t.signal, netName(t.connectedNetId), name(t.locationBlockId), t.required ? "yes" : "opt", t.reason]));
  // 17b. Firmware Skeleton Implications
  {
    const fw = firmwareConfig ?? buildDefaultFirmwareConfig(project);
    const fwIssues = validateFirmware(project, fw);
    L.push("### Firmware skeleton implications", "");
    L.push(`- Framework: ${fw.targetFramework} · board: ${fw.boardTarget} · fw ${fw.firmwareVersion} · transport: ${fw.telemetryTransport}.`);
    L.push(`- Soil ADC on GPIO${fw.pins.soilAdc}; I2C on SDA ${fw.pins.i2cSda}/SCL ${fw.pins.i2cScl}; LED ${fw.pins.statusLed}; button ${fw.pins.pairButton}.`);
    if (fwIssues.length === 0) L.push("- No firmware pin/contract warnings.");
    else fwIssues.forEach((i) => L.push(`- ${ICON[i.severity] ?? ""} **${i.message}** ${i.recommendation}`));
    L.push("");
  }
  // 17c. Telemetry Contract
  {
    const tc = telemetryContract ?? buildDefaultTelemetryContract(project);
    L.push("### Telemetry contract", "");
    L.push(exportTelemetryContractBrief(tc), "");
  }
  // 17d. Prototype Test Plan
  {
    const tp = testPlan ?? buildDefaultTestPlan(project);
    L.push("### Prototype test plan", "");
    L.push(exportTestPlanBrief(tp), "");
  }
  // 17e. Pilot Manufacturing Pack
  {
    const pack = pilotPack ?? buildDefaultPilotPack(project);
    const deps = {
      project,
      componentLibrary,
      componentMappings: componentMappings ?? buildComponentMappings(project, componentLibrary),
      pcbConstraints: pcbConstraints ?? buildPcbConstraints(project),
      firmwareConfig: firmwareConfig ?? buildDefaultFirmwareConfig(project),
      telemetryContract: telemetryContract ?? buildDefaultTelemetryContract(project),
      testPlan: testPlan ?? buildDefaultTestPlan(project),
    };
    L.push("### Pilot manufacturing pack", "");
    L.push(exportPilotPackBrief(pack, deps), "");
  }
  // 18. PCB Layout Constraints
  L.push("## 18. PCB Layout Constraints", "");
  if (project.layoutConstraints.length) project.layoutConstraints.forEach((c) => L.push(`- **[${c.scope}]** ${c.text}`));
  else L.push("_None captured._");
  L.push("");
  {
    const constraints = pcbConstraints ?? buildPcbConstraints(project);
    L.push("### Generated PCB layout constraints", "");
    L.push(exportPcbConstraintsBrief(project, constraints), "");
  }
  // 19. Enclosure and Mechanical Notes
  L.push("## 19. Enclosure and Mechanical Notes", "");
  const mech = cat((b) => b.category === "note" || b.zone === "mechanical");
  if (mech.length) mech.forEach((b) => L.push(`- **${b.name}:** ${b.notes ?? b.description ?? ""}`));
  else L.push("- Target IP54+; UV-tolerant; condensation management; cable strain relief; QR/label handles device identity.");
  L.push("");
  // 20. Validation Results
  L.push("## 20. Validation Results", "", `**${counts.critical} critical · ${counts.error} error · ${counts.warning} warning · ${counts.info} info**`, "");
  if (results.length === 0) L.push("_No automated findings. Still requires expert review._");
  else results.forEach((r) => L.push(`- ${ICON[r.severity]} **${r.title}:** ${r.message} — ${r.recommendation}`));
  L.push("");
  if (copilotFindings.length > 0) {
    L.push("### Hardware Copilot findings", "");
    copilotFindings.forEach((c) => L.push(`- **${c.title}** _(${c.severity})_ — ${c.description}`));
    L.push("");
  }
  // 21. Hardware Risk Register
  L.push("## 21. Hardware Risk Register", "");
  table(["Risk", "Severity", "Mitigation"], project.risks.map((r) => [r.title, r.severity, r.mitigation ?? r.description]));
  // 22. Expert Review Questions
  L.push("## 22. Expert Review Questions", "");
  project.reviewQuestions.forEach((q, i) => L.push(`${i + 1}. ${q.question}`));
  L.push("");
  // 23. Revision 0.1 Readiness Checklist
  L.push("## 23. Revision 0.1 Readiness Checklist", "");
  [
    "0 critical/error validation findings",
    "USB-first power path + CC resistors",
    "Regulator sized for Wi-Fi peaks",
    "ESP32 antenna keepout documented",
    "Soil ADC on ADC1 + analog protection",
    "I2C pull-ups present",
    "All required test points present",
    "BOM candidates + alternatives",
    "Review pack + prompts prepared",
  ].forEach((c) => L.push(`- [ ] ${c}`));
  L.push("");
  // 24. Recommended Next Steps
  L.push("## 24. Recommended Next Steps", "");
  [
    "Resolve every critical + error finding.",
    "Bench-prototype sensors on a dev board; log a real greenhouse run.",
    "Send this pack + the expert-review prompt to an electronics engineer.",
    "Confirm regulator sizing + antenna keepout.",
    "Decide light sensor + battery scope for Rev 0.1.",
    "Freeze scope, then draw the schematic + PCB and run ERC.",
  ].forEach((c) => L.push(`- ${c}`));
  L.push("", "---", "", `_Generated by Bloomii Schematic Sketcher · ${new Date().toISOString().slice(0, 10)} · ${EXPORT_DISCLAIMER}_`, "");

  return L.join("\n");
}
