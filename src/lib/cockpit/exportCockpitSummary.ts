import type { ExecutionFile } from "@/lib/readiness/readinessTypes";
import { generateExecutionPackFiles } from "@/lib/readiness/readinessEngine";
import { exportTraceabilityMatrixMarkdown, exportTraceabilityGapsMarkdown } from "@/lib/traceability";
import {
  currentRevision,
  evaluateAllGates,
  exportReleaseNotesMarkdown,
  exportRevisionHistoryMarkdown,
  exportExpertFeedbackResponseLog,
  type RevisionDeps,
} from "@/lib/revisions";
import { exportExpertReviewSummary } from "@/lib/expertReview";
import { exportFmeaMarkdown, exportMitigationPlan } from "@/lib/fmea";
import { DEFAULT_RAIL_NAME, DEFAULT_RAIL_VOLTAGE, exportElectricalBudgetReport } from "@/lib/electrical";
import { exportMechanicalRequirements, exportPcbEnclosureInterface } from "@/lib/mechanical";
import { exportCalibrationPlan, exportDataQualityRulesMarkdown } from "@/lib/sensorQuality";
import { CHECKLIST_CATEGORY_LABEL } from "@/lib/bringup";
import { exportCompliancePrecheckReport, deriveComplianceSignals } from "@/lib/compliance";
import {
  COCKPIT_DISCLAIMER,
  OVERALL_CATEGORY_IDS,
  STATUS_LABEL,
  STAGE_LABEL,
} from "./cockpitTypes";
import { cockpitDepsOf, computeCockpit, type CockpitInput } from "./engineeringReadinessEngine";

export interface ExecutionPackManifest {
  project: string;
  revision: string;
  generatedAt: string;
  includedArtifacts: string[];
  missingArtifacts: string[];
  criticalWarnings: string[];
  blockers: string[];
  nextActions: string[];
  disclaimer: string;
}

function traceCtx(input: CockpitInput) {
  return { project: input.project, telemetryContract: input.telemetryContract, testPlan: input.testPlan, pcbConstraints: input.pcbConstraints };
}

function revDepsOf(input: CockpitInput): RevisionDeps {
  return {
    project: input.project,
    componentLibrary: input.componentLibrary,
    componentMappings: input.componentMappings,
    pcbConstraints: input.pcbConstraints,
    pcbBoard: input.pcbBoard,
    firmwareConfig: input.firmwareConfig,
    telemetryContract: input.telemetryContract,
    testPlan: input.testPlan,
    pilotPack: input.pilotPack,
    requirements: input.traceabilityRequirements,
    traceabilityLinks: input.traceabilityLinks,
  };
}

function elecDepsOf(input: CockpitInput) {
  return {
    assumptions: input.electricalAssumptions,
    consumers: input.powerConsumers,
    railName: DEFAULT_RAIL_NAME,
    voltage: DEFAULT_RAIL_VOLTAGE,
    regulatorInput: input.regulatorInput,
    batteryInput: input.batteryInput,
    i2cInput: input.i2cInput,
    adcInput: input.adcInput,
    ledInput: input.ledInput,
  };
}

function bringupChecklistMarkdown(input: CockpitInput): string {
  const L: string[] = ["# Bloomii Bring-Up Checklist", "", "> Prepared for bench bring-up. Passing bring-up does not mean commercial readiness.", ""];
  const byCat = new Map<string, typeof input.bringupChecklist>();
  for (const it of input.bringupChecklist) {
    const arr = byCat.get(it.category) ?? [];
    arr.push(it);
    byCat.set(it.category, arr);
  }
  for (const [category, items] of byCat) {
    L.push(`## ${CHECKLIST_CATEGORY_LABEL[category as keyof typeof CHECKLIST_CATEGORY_LABEL] ?? category}`);
    for (const it of items) L.push(`- [ ] ${it.code} — ${it.title} (${it.priority})`);
    L.push("");
  }
  return L.join("\n");
}

function complianceSignalsOf(input: CockpitInput) {
  return deriveComplianceSignals({
    blocks: input.project.blocks.map((b) => ({ id: b.id, name: b.name, category: b.category, status: b.status })),
    ipTarget: input.enclosureConcept.ipTarget,
    materialAssumption: input.enclosureConcept.materialAssumption,
    powerAdapterSupplied: false,
    pilotOrCommercialIntent: true,
  });
}

/** readiness_summary.md — the cockpit's own module-scored summary. */
export function exportReadinessSummaryMarkdown(input: CockpitInput): string {
  const cockpit = computeCockpit(input);
  const L: string[] = [];
  L.push(`# Bloomii Hardware Execution Readiness Summary (rev ${input.project.revision})`);
  L.push("");
  L.push(`> ${COCKPIT_DISCLAIMER}`);
  L.push("");
  L.push("## Overall status");
  for (const id of OVERALL_CATEGORY_IDS) {
    const c = cockpit.byId[id];
    L.push(`- **${c.title}:** ${STATUS_LABEL[c.status]} (${c.score}%)`);
  }
  L.push("");
  L.push(`Current revision: **${cockpit.revision.revisionCode}** — ${cockpit.revision.name} (${cockpit.revision.status}). Release notes: ${cockpit.revision.hasReleaseNotes ? "yes" : "no"}.`);
  L.push("");
  L.push("## Module readiness", "", "| Module | Score | Status |", "| --- | --- | --- |");
  for (const c of cockpit.categories.filter((x) => !OVERALL_CATEGORY_IDS.includes(x.id))) {
    L.push(`| ${c.title} | ${c.score}% | ${STATUS_LABEL[c.status]} |`);
  }
  L.push("");
  L.push("## Blockers", "");
  if (cockpit.blockers.length === 0) L.push("- None.");
  else for (const b of cockpit.blockers) L.push(`- [${b.severity}] ${b.message} — ${b.recommendation}`);
  L.push("");
  L.push("## Top risks", "");
  if (cockpit.topRisks.length === 0) L.push("- None recorded.");
  else for (const r of cockpit.topRisks) L.push(`- (${r.severity}, ${r.source}) ${r.title}`);
  L.push("");
  L.push("## Recommended next hardware actions", "");
  for (const a of cockpit.nextActions) L.push(`- (${a.priority} · ${STAGE_LABEL[a.estimatedStage]}) ${a.title} → ${a.suggestedOutput}`);
  L.push("");
  L.push("_Bloomii is NOT manufacturing-ready. This is an engineering-readiness estimate for planning only._");
  return L.join("\n");
}

/** Every file in the full execution pack (base pack + all newer-module artifacts). */
export function generateFullExecutionPackFiles(input: CockpitInput): ExecutionFile[] {
  const deps = cockpitDepsOf(input);
  const base = generateExecutionPackFiles(deps).filter((f) => f.name !== "readiness_summary.md");
  const rev = currentRevision(input.revisions, input.currentRevisionId);
  const gates = rev ? evaluateAllGates(revDepsOf(input), rev, input.hardwareChanges) : [];
  const ctx = traceCtx(input);

  const extra: ExecutionFile[] = [
    { name: "requirements_traceability_matrix.md", content: exportTraceabilityMatrixMarkdown(ctx, input.traceabilityRequirements, input.traceabilityLinks) },
    { name: "traceability_gaps.md", content: exportTraceabilityGapsMarkdown(ctx, input.traceabilityRequirements, input.traceabilityLinks) },
    { name: "hardware_revision_history.md", content: exportRevisionHistoryMarkdown(input.revisions, input.hardwareChanges) },
    { name: "current_revision_release_notes.md", content: rev ? exportReleaseNotesMarkdown(rev, input.hardwareChanges, gates) : "_No current revision._" },
    { name: "expert_review_summary.md", content: exportExpertReviewSummary(input.expertReviewSessions, input.expertFeedbackItems) },
    { name: "expert_feedback_response_log.md", content: exportExpertFeedbackResponseLog(input.revisions, input.hardwareChanges) },
    { name: "hardware_fmea.md", content: exportFmeaMarkdown(input.fmeaItems) },
    { name: "fmea_mitigation_plan.md", content: exportMitigationPlan(input.fmeaItems) },
    { name: "electrical_budget_report.md", content: exportElectricalBudgetReport(elecDepsOf(input)) },
    { name: "mechanical_requirements.md", content: exportMechanicalRequirements(input.enclosureConcept, input.mechanicalConstraints) },
    { name: "pcb_enclosure_interface.md", content: exportPcbEnclosureInterface(input.enclosureConcept, input.mechanicalConstraints) },
    { name: "sensor_calibration_plan.md", content: exportCalibrationPlan(input.calibrationProcedures) },
    { name: "data_quality_rules.md", content: exportDataQualityRulesMarkdown(input.dataQualityRules) },
    { name: "bringup_checklist.md", content: bringupChecklistMarkdown(input) },
    { name: "compliance_precheck_report.md", content: exportCompliancePrecheckReport(input.complianceAreas, input.complianceChecklist, input.complianceRisks, complianceSignalsOf(input)) },
    { name: "readiness_summary.md", content: exportReadinessSummaryMarkdown(input) },
  ];
  return [...base, ...extra];
}

/** Build the execution pack manifest. */
export function buildExecutionPackManifest(input: CockpitInput): ExecutionPackManifest {
  const cockpit = computeCockpit(input);
  const files = generateFullExecutionPackFiles(input);
  const missing = cockpit.categories
    .filter((c) => !OVERALL_CATEGORY_IDS.includes(c.id) && c.status === "not_started")
    .map((c) => `${c.title} (not started)`);
  return {
    project: input.project.projectName,
    revision: input.project.revision,
    generatedAt: new Date().toISOString(),
    includedArtifacts: files.map((f) => f.name),
    missingArtifacts: missing,
    criticalWarnings: cockpit.blockers.filter((b) => b.severity === "critical").map((b) => b.message),
    blockers: cockpit.blockers.map((b) => b.message),
    nextActions: cockpit.nextActions.map((a) => a.title),
    disclaimer: COCKPIT_DISCLAIMER,
  };
}

/** Single-file bundle of the whole execution pack (no zip dependency). */
export function generateFullExecutionPackBundle(input: CockpitInput): string {
  const files = generateFullExecutionPackFiles(input);
  const manifest = buildExecutionPackManifest(input);
  const L: string[] = [];
  L.push("############################################################################");
  L.push(`# Bloomii Full Execution Pack — ${input.project.projectName} (rev ${input.project.revision})`);
  L.push("# Expert-review + PCB-prep + prototype-prep + pilot-prep artifacts.");
  L.push("# NOT manufacturing-ready, NOT certified. Split each ===== FILE ===== block into its own file.");
  L.push("############################################################################", "");
  L.push("===== FILE: execution_pack_manifest.json =====", "", JSON.stringify(manifest, null, 2), "", "===== END FILE: execution_pack_manifest.json =====", "");
  for (const f of files) {
    L.push(`===== FILE: ${f.name} =====`, "", f.content, "", `===== END FILE: ${f.name} =====`, "");
  }
  return L.join("\n");
}
