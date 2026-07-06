import type { Project } from "@/types/schema";
import { validateProject, summarizeValidation } from "@/lib/validation";
import { EXPORT_DISCLAIMER } from "./exportTypes";

function active(project: Project) {
  return project.blocks.filter((b) => b.status !== "excluded");
}
function name(project: Project, id?: string) {
  return id ? project.blocks.find((b) => b.id === id)?.name ?? id : "";
}

/** Polished expert-review request. */
export function exportExpertPrompt(project: Project): string {
  const validation = validateProject(project);
  const counts = summarizeValidation(validation);
  const inScope = active(project).filter((b) => b.status === "required").map((b) => b.name);
  const concerns = validation.filter((v) => v.severity === "critical" || v.severity === "error").map((v) => `- ${v.title}: ${v.message}`);

  return [
    "Bloomii MVP Hardware Architecture — Expert Review Request",
    "",
    EXPORT_DISCLAIMER,
    "",
    "## What Bloomii is",
    project.productContext,
    "",
    "## Hardware stage",
    `${project.lifecycleStage}. This is an architecture sketch (${project.revision}) — no schematic capture or PCB layout yet.`,
    "",
    "## What we need reviewed",
    "A brutally honest review of the architecture before we commit to a schematic/PCB.",
    "",
    "## Current architecture summary",
    ...active(project).map((b) => `- ${b.name} [${b.category}, ${b.status}, risk:${b.riskLevel}]`),
    "",
    "## Operating environment",
    project.operatingEnvironment,
    "",
    "## In-scope features",
    inScope.length ? inScope.map((s) => `- ${s}`).join("\n") : "- (none marked required)",
    "",
    "## Explicit exclusions",
    project.hardExclusions.map((x) => `- ${x}`).join("\n"),
    "",
    "## Known concerns",
    concerns.length ? concerns.join("\n") : `- Automated self-check: ${counts.critical} critical, ${counts.error} error, ${counts.warning} warning.`,
    "",
    "## Review questions",
    project.reviewQuestions.map((q, i) => `${i + 1}. ${q.question}`).join("\n"),
    "",
    "## Requested output from you",
    "- Critical risks (what will actually fail?)",
    "- What to simplify or remove before a PCB",
    "- Schematic concerns",
    "- Layout concerns (antenna, thermal, analog)",
    "- BOM concerns (risky/expensive/hard-to-source parts)",
    "- Certification concerns (CE/RoHS, RF)",
    "- Pilot-readiness assessment for a 5–10 board run",
    "",
    "Thank you — we're optimising for a simple, trustworthy Rev 0.1, not a feature-rich board.",
  ].join("\n");
}

/** Structured brief for a schematic / PCB designer. */
export function exportPcbPrompt(project: Project): string {
  const nm = (id?: string) => name(project, id);
  const sensors = active(project).filter((b) => b.category === "sensor").map((b) => b.name);
  return [
    "Bloomii MVP — Schematic / PCB Design Brief",
    "",
    EXPORT_DISCLAIMER,
    "",
    "## Design objective",
    `A simple, reliable, USB-powered ESP32 greenhouse monitor (${project.revision}). Turn this architecture sketch into a reviewed schematic + PCB. Apply your own engineering judgement and flag anything unsafe or unmanufacturable.`,
    "",
    "## Required blocks",
    ...active(project).map((b) => `- ${b.name} (${b.category})`),
    "",
    "## Power architecture",
    "- USB-C input (power-only) with 5.1k CC resistors.",
    "- Input protection: TVS + reverse-polarity + resettable fuse.",
    "- 3.3V regulator sized for ESP32 Wi-Fi peaks (~500 mA bursts) with bulk + decoupling caps.",
    ...project.powerRails.map((r) => `- Rail ${r.name} (${r.voltage}) from ${nm(r.sourceBlockId)} → ${r.consumers.map(nm).join(", ")}`),
    "",
    "## MCU / connectivity",
    "- Pre-certified ESP32-class module; respect antenna keepout.",
    "- EN + IO0 boot straps with correct RC/pull config.",
    "- Soil ADC on an ADC1-capable pin (never ADC2 with Wi-Fi active).",
    "",
    "## Sensor interfaces",
    sensors.length ? sensors.map((s) => `- ${s} on shared I2C with 4.7k pull-ups to 3V3.`).join("\n") : "- I2C sensors on a shared bus with pull-ups.",
    "- Temp/RH placed for airflow, away from regulator/MCU heat, protected from condensation.",
    "",
    "## Soil probe interface",
    "- External wired capacitive probe: power, signal, GND (waterproof connector + strain relief).",
    "- Analog protection/filter (series R + RC + ESD clamp) BEFORE the ADC.",
    "",
    "## Debug / test requirements",
    "- UART programming/debug header (TX/RX/EN/IO0 + 3V3/GND).",
    "- Test points: " + project.testPoints.map((t) => t.label).join(", ") + ".",
    "",
    "## Layout zones",
    "- Power · MCU/Antenna · Sensor Exposure · Soil/Analog · Debug · Mechanical.",
    ...project.layoutConstraints.map((c) => `- [${c.scope}] ${c.text}`),
    "",
    "## Enclosure / environment constraints",
    `- ${project.operatingEnvironment}`,
    "- Target IP54+; UV-tolerant; condensation management; cable strain relief.",
    "",
    "## Exclusions (do NOT add)",
    project.hardExclusions.map((x) => `- ${x}`).join("\n"),
    "",
    "## Deliverables",
    "- Schematic (with your corrections + rationale)",
    "- PCB layout honouring the constraints above",
    "- BOM (part/footprint choices; flag risky/expensive parts)",
    "- Firmware pin map",
    "- Test point plan",
    "- Assembly notes",
    "- Risk notes + what to remove/simplify before a pilot",
  ].join("\n");
}
