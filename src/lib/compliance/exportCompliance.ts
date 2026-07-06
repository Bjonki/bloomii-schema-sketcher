import { toCsv } from "@/lib/export/exportTypes";
import {
  AREA_STATUS_LABEL,
  CHECKLIST_ITEM_STATUS_LABEL,
  COMPLIANCE_DISCLAIMER,
  PRIORITY_LABEL,
  REGION_LABEL,
  RELEVANCE_LABEL,
  RISK_STATUS_LABEL,
  SEVERITY_LABEL,
  type ComplianceArea,
  type ComplianceChecklistItem,
  type ComplianceRisk,
  type HardwareComplianceSignals,
} from "./complianceTypes";
import {
  buildAdvisorQuestions,
  checklistForArea,
  computeComplianceWarnings,
  summarizeCompliance,
  type ComplianceWarning,
} from "./complianceEngine";

/**
 * Compliance pre-check exports (deterministic text/CSV). Every markdown export
 * carries the pre-check disclaimer. Nothing here is a certification or claim.
 *
 * 1. compliance_precheck_report.md
 * 2. compliance_checklist.csv
 * 3. regulatory_advisor_questions.md
 * 4. pilot_user_warning_notes.md
 * 5. documentation_needed_for_commercialization.md
 */

function severityTag(s: ComplianceWarning["severity"]): string {
  return s === "critical" ? "CRITICAL" : s === "warning" ? "WARNING" : "INFO";
}

export function exportCompliancePrecheckReport(
  areas: ComplianceArea[],
  checklist: ComplianceChecklistItem[],
  risks: ComplianceRisk[],
  signals: HardwareComplianceSignals,
): string {
  const summary = summarizeCompliance(areas, checklist, risks);
  const warnings = computeComplianceWarnings({ areas, checklist, risks, signals });
  const L: string[] = [];
  L.push("# Bloomii — Hardware Compliance Pre-Check Report");
  L.push("");
  L.push(`> ${COMPLIANCE_DISCLAIMER}`);
  L.push("");
  L.push("## Product scope (Rev 0.1)");
  L.push("- USB-powered low-voltage greenhouse device");
  L.push("- ESP32-class Wi-Fi/BLE module");
  L.push("- Temp/humidity sensor, light sensor, wired soil probe");
  L.push("- No mains switching, no automation, no battery-first architecture");
  L.push("- Possible future battery/accessory variants (out of current scope)");
  L.push("");
  L.push("## Hardware signals detected");
  L.push(`- Radio (Wi-Fi/BLE): ${signals.hasRadio ? "yes" : "no"}`);
  L.push(`- Battery/charger present: ${signals.hasBatteryCharger ? "yes" : "no"}`);
  L.push(`- Mains/relay present: ${signals.hasMainsOrRelay ? "yes" : "no"}`);
  L.push(`- Power adapter supplied: ${signals.powerAdapterSupplied ? "yes" : "no"}`);
  L.push(`- IP rating targeted/claimed: ${signals.ipRatingClaimed ? "yes" : "no"}`);
  L.push(`- Enclosure material decided: ${signals.enclosureMaterialKnown ? "yes" : "no"}`);
  L.push("");
  L.push("## Pre-check summary");
  L.push(`- Areas: ${summary.totalAreas} (relevant now: ${summary.relevantNow}, relevant later: ${summary.relevantLater}, not relevant now: ${summary.notRelevant}, needs advisor: ${summary.needsAdvisor})`);
  L.push(`- Checklist: ${summary.checklistDone}/${summary.checklistTotal} done — ${summary.mustOpen} must-before-commercial open, ${summary.shouldOpen} should-before-pilot open`);
  L.push(`- Risks: ${summary.risksOpen}/${summary.risksTotal} open (${summary.risksHighOrCriticalOpen} high/critical)`);
  L.push("");
  L.push("## Pre-check warnings");
  if (warnings.length === 0) L.push("- None for the current inputs.");
  else for (const w of warnings) L.push(`- **${severityTag(w.severity)}:** ${w.message} → ${w.recommendation}`);
  L.push("");
  L.push("## Areas");
  for (const a of areas) {
    L.push(`### ${a.name} — ${REGION_LABEL[a.region]}`);
    L.push(`- Relevance: ${RELEVANCE_LABEL[a.relevance]} · Status: ${AREA_STATUS_LABEL[a.status]}`);
    L.push(`- ${a.description}`);
    if (a.whyItMatters) L.push(`- Why it matters: ${a.whyItMatters}`);
    if (a.currentScopeNotes) L.push(`- Current scope: ${a.currentScopeNotes}`);
    if (a.linkedHardwareFeatures.length) L.push(`- Hardware features: ${a.linkedHardwareFeatures.join(", ")}`);
    if (a.requiredEvidence.length) L.push(`- Evidence needed: ${a.requiredEvidence.join("; ")}`);
    const items = checklistForArea(checklist, a.id);
    if (items.length) {
      L.push("- Checklist:");
      for (const it of items) L.push(`  - [${it.status === "done" ? "x" : " "}] ${it.title} (${PRIORITY_LABEL[it.priority]}, ${CHECKLIST_ITEM_STATUS_LABEL[it.status]})`);
    }
    if (a.notes) L.push(`- Notes: ${a.notes}`);
    L.push("");
  }
  L.push("## Risks");
  for (const r of risks) {
    L.push(`- **${r.title}** (${SEVERITY_LABEL[r.severity]}, ${RISK_STATUS_LABEL[r.status]}): ${r.description}`);
    if (r.mitigation) L.push(`  - Mitigation: ${r.mitigation}`);
    if (r.advisorQuestion) L.push(`  - Advisor question: ${r.advisorQuestion}`);
  }
  L.push("");
  L.push("_This pre-check does not certify the product and is not legal advice._");
  return L.join("\n");
}

export function exportComplianceChecklistCsv(areas: ComplianceArea[], checklist: ComplianceChecklistItem[]): string {
  const areaName = (id: string) => areas.find((a) => a.id === id)?.name ?? id;
  const rows = checklist.map((c) => [
    areaName(c.areaId),
    c.title,
    PRIORITY_LABEL[c.priority],
    CHECKLIST_ITEM_STATUS_LABEL[c.status],
    c.evidence,
    c.relatedArtifacts.join("; "),
    c.notes,
  ]);
  return toCsv(["Area", "Item", "Priority", "Status", "Evidence", "Related artifacts", "Notes"], rows);
}

export function exportRegulatoryAdvisorQuestions(areas: ComplianceArea[], risks: ComplianceRisk[]): string {
  const groups = buildAdvisorQuestions(areas, risks);
  const L: string[] = [];
  L.push("# Bloomii — Regulatory & Compliance Advisor Questions");
  L.push("");
  L.push(`> ${COMPLIANCE_DISCLAIMER}`);
  L.push("");
  L.push("Bring these questions to qualified advisors. They are a starting point, not a complete list.");
  L.push("");
  if (groups.length === 0) L.push("_No advisor questions generated._");
  for (const g of groups) {
    L.push(`## ${g.roleLabel}`);
    for (const q of g.questions) L.push(`- (${q.areaName}) ${q.question}`);
    L.push("");
  }
  return L.join("\n");
}

export function exportPilotUserWarningNotes(): string {
  const L: string[] = [];
  L.push("# Bloomii — Pilot User Warning Notes (Draft)");
  L.push("");
  L.push(`> ${COMPLIANCE_DISCLAIMER}`);
  L.push("");
  L.push("These are conservative draft notes for a prototype/pilot device. Review with an advisor before use.");
  L.push("");
  L.push("- This is a prototype / pilot device, not a finished commercial product.");
  L.push("- USB-powered only. Use the specified USB power source; do not modify the power input.");
  L.push("- Do not submerge the device in water or liquid.");
  L.push("- Keep the device away from direct water spray unless you have been specifically instructed that the design supports it.");
  L.push("- Requires working greenhouse Wi-Fi to report data.");
  L.push("- The soil probe measures only the local soil area around the probe — not the whole pot or bed.");
  L.push("- Bloomii provides guidance and information, not automation. It does not control watering or any equipment.");
  L.push("- This is not a safety device and must not be relied upon for safety-critical decisions.");
  L.push("- You remain responsible for your plant care decisions.");
  L.push("- Report any condensation, power, connectivity or sensor issues promptly.");
  return L.join("\n");
}

export function exportDocumentationNeeded(areas: ComplianceArea[], checklist: ComplianceChecklistItem[]): string {
  const L: string[] = [];
  L.push("# Bloomii — Documentation Needed for Commercialization");
  L.push("");
  L.push(`> ${COMPLIANCE_DISCLAIMER}`);
  L.push("");
  L.push("Documentation and evidence to gather as the product moves from prototype toward commercial readiness.");
  L.push("");
  L.push("## Core engineering artifacts");
  L.push("- [ ] Schematic (reviewed)");
  L.push("- [ ] PCB design files (Gerbers, fab/assembly notes)");
  L.push("- [ ] BOM with per-line RoHS status");
  L.push("- [ ] Selected radio module datasheet + certification documents");
  L.push("- [ ] Antenna / layout integration notes (radio approval conditions)");
  L.push("- [ ] Enclosure material selection + UV/heat rationale");
  L.push("- [ ] Power rating / power input specification");
  L.push("- [ ] User manual with warnings and limitations");
  L.push("- [ ] Label content (pilot + commercial)");
  L.push("- [ ] Test reports (EMC, radio, ingress) — later, from qualified testing");
  L.push("- [ ] Declaration documents (e.g. EU Declaration of Conformity) — later");
  L.push("");
  L.push("## Evidence by compliance area");
  for (const a of areas) {
    if (a.requiredEvidence.length === 0) continue;
    L.push(`### ${a.name} (${AREA_STATUS_LABEL[a.status]})`);
    for (const e of a.requiredEvidence) L.push(`- [ ] ${e}`);
    L.push("");
  }
  L.push("## Outstanding must-before-commercial items");
  const must = checklist.filter((c) => c.priority === "must_before_commercial" && c.status !== "done" && c.status !== "not_applicable");
  if (must.length === 0) L.push("- None outstanding.");
  else for (const m of must) L.push(`- [ ] ${m.title}`);
  return L.join("\n");
}
