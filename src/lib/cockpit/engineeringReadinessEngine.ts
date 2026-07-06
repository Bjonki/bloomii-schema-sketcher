import type { Project } from "@/types/schema";
import { computeCockpitReadiness, type CockpitDeps } from "@/lib/readiness/readinessEngine";
import type { CategoryReadiness, ReadinessCategoryId as OldCategoryId } from "@/lib/readiness/readinessTypes";
import type { EdaComponentMapping } from "@/lib/eda";
import type { ComponentLibraryEntry, ComponentMapping } from "@/lib/components";
import type { PcbBoardConfig, PcbConstraint } from "@/lib/pcb";
import type { FirmwareConfig } from "@/lib/firmware";
import type { TelemetryContract } from "@/lib/telemetry";
import type { TestPlan } from "@/lib/testing";
import type { PilotPack } from "@/lib/pilot";
import type { HardwareRequirement, TraceabilityContext, TraceabilityLink } from "@/lib/traceability";
import { computeCoverageSummary } from "@/lib/traceability";
import type { HardwareChange, HardwareRevision } from "@/lib/revisions";
import { currentRevision, summarizeRevisions } from "@/lib/revisions";
import type { ExpertAction, ExpertFeedbackItem, ExpertReviewSession } from "@/lib/expertReview";
import { summarizeFeedback } from "@/lib/expertReview";
import type { FmeaItem } from "@/lib/fmea";
import { computeFmeaReadiness, summarizeFmea, sortByRpn } from "@/lib/fmea";
import type {
  AdcInput,
  BatteryInput,
  ElectricalAssumption,
  I2cInput,
  LedInput,
  PowerConsumer,
  RegulatorInput,
} from "@/lib/electrical";
import { DEFAULT_RAIL_NAME, DEFAULT_RAIL_VOLTAGE, computeElectricalReadiness } from "@/lib/electrical";
import type { EnclosureConcept, MechanicalConstraint } from "@/lib/mechanical";
import { computeMechanicalReadiness } from "@/lib/mechanical";
import type {
  DataQualityRule,
  PlausibilityRange,
  SensorCalibrationProcedure,
  SensorTrustState,
} from "@/lib/sensorQuality";
import { computeSensorQualityReadiness } from "@/lib/sensorQuality";
import type { BringupIssue, BringupRun, PrototypeDevice, BringupChecklistItem } from "@/lib/bringup";
import { computeBringupReadiness } from "@/lib/bringup";
import type { ComplianceArea, ComplianceChecklistItem, ComplianceRisk } from "@/lib/compliance";
import { computeComplianceReadiness, deriveComplianceSignals } from "@/lib/compliance";
import {
  CATEGORY_SECTION,
  CATEGORY_TITLE,
  READINESS_CATEGORY_IDS,
  statusFromScore,
  type CockpitTopRisk,
  type EngineeringCockpit,
  type EngineeringReadinessCategory,
  type EngineeringReadinessStatus,
  type ReadinessCategoryId,
  type RevisionStatusView,
} from "./cockpitTypes";
import { computeEngineeringBlockers } from "./blockerEngine";
import { computeNextHardwareActions } from "./nextHardwareActions";

/** Every slice of the store the cockpit reads. */
export interface CockpitInput {
  project: Project;
  edaMappings: EdaComponentMapping[];
  componentLibrary: ComponentLibraryEntry[];
  componentMappings: ComponentMapping[];
  pcbConstraints: PcbConstraint[];
  pcbBoard: PcbBoardConfig;
  firmwareConfig: FirmwareConfig;
  telemetryContract: TelemetryContract;
  testPlan: TestPlan;
  pilotPack: PilotPack;
  traceabilityRequirements: HardwareRequirement[];
  traceabilityLinks: TraceabilityLink[];
  revisions: HardwareRevision[];
  hardwareChanges: HardwareChange[];
  currentRevisionId: string;
  expertReviewSessions: ExpertReviewSession[];
  expertFeedbackItems: ExpertFeedbackItem[];
  expertActions: ExpertAction[];
  fmeaItems: FmeaItem[];
  electricalAssumptions: ElectricalAssumption[];
  powerConsumers: PowerConsumer[];
  regulatorInput: RegulatorInput;
  batteryInput: BatteryInput;
  i2cInput: I2cInput;
  adcInput: AdcInput;
  ledInput: LedInput;
  enclosureConcept: EnclosureConcept;
  mechanicalConstraints: MechanicalConstraint[];
  calibrationProcedures: SensorCalibrationProcedure[];
  dataQualityRules: DataQualityRule[];
  plausibilityRanges: PlausibilityRange[];
  sensorTrustStates: SensorTrustState[];
  prototypeDevices: PrototypeDevice[];
  bringupRuns: BringupRun[];
  bringupChecklist: BringupChecklistItem[];
  bringupIssues: BringupIssue[];
  complianceAreas: ComplianceArea[];
  complianceChecklist: ComplianceChecklistItem[];
  complianceRisks: ComplianceRisk[];
}

const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n)));

export function cockpitDepsOf(input: CockpitInput): CockpitDeps {
  return {
    project: input.project,
    edaMappings: input.edaMappings,
    componentLibrary: input.componentLibrary,
    componentMappings: input.componentMappings,
    pcbConstraints: input.pcbConstraints,
    pcbBoard: input.pcbBoard,
    firmwareConfig: input.firmwareConfig,
    telemetryContract: input.telemetryContract,
    testPlan: input.testPlan,
    pilotPack: input.pilotPack,
  };
}

function traceCtxOf(input: CockpitInput): TraceabilityContext {
  return {
    project: input.project,
    telemetryContract: input.telemetryContract,
    testPlan: input.testPlan,
    pcbConstraints: input.pcbConstraints,
  };
}

function cat(
  id: ReadinessCategoryId,
  score: number,
  status: EngineeringReadinessStatus,
  blockers: string[],
  warnings: string[],
  nextActions: string[],
  explanation: string,
): EngineeringReadinessCategory {
  return { id, title: CATEGORY_TITLE[id], score: clamp(score), status, blockers, warnings, nextActions, linkedSection: CATEGORY_SECTION[id], explanation };
}

/** Convert an existing readiness-engine category into the cockpit category. */
function adapt(id: ReadinessCategoryId, src: CategoryReadiness | undefined, explanation: string): EngineeringReadinessCategory {
  if (!src) return cat(id, 0, "not_started", [], [], [], explanation);
  const status: EngineeringReadinessStatus = src.status;
  return { id, title: CATEGORY_TITLE[id], score: clamp(src.score), status, blockers: src.blockers, warnings: src.warnings, nextActions: src.nextActions, linkedSection: CATEGORY_SECTION[id], explanation };
}

// ---------- module categories built from the newer engines ----------

function traceabilityCategory(input: CockpitInput): EngineeringReadinessCategory {
  const s = computeCoverageSummary(input.traceabilityRequirements, traceCtxOf(input), input.traceabilityLinks);
  const blockers: string[] = [];
  const warnings: string[] = [];
  const nextActions: string[] = [];
  if (s.mustUncovered > 0) {
    blockers.push(`${s.mustUncovered} must requirement(s) not covered by implementation + tests.`);
    nextActions.push("Link must requirements to implementation and test cases in Traceability.");
  }
  if (s.exclusionsVerified < s.exclusionsTotal) {
    blockers.push(`${s.exclusionsTotal - s.exclusionsVerified} scope-exclusion requirement(s) not verified.`);
    nextActions.push("Verify scope exclusions — remove any excluded feature that appears in required hardware.");
  }
  if (s.withoutTests > 0) warnings.push(`${s.withoutTests} requirement(s) have no linked test.`);
  const score = s.totalRequirements === 0 ? 0 : clamp(s.averageScore - s.mustUncovered * 5);
  const started = s.totalRequirements > 0;
  const status = statusFromScore(score, blockers, started);
  return cat("traceability", score, status, blockers, warnings, nextActions, started ? `${s.mustCovered}/${s.mustTotal} must requirements covered.` : "No requirements captured yet.");
}

function revisionControlCategory(input: CockpitInput): EngineeringReadinessCategory {
  const rev = currentRevision(input.revisions, input.currentRevisionId);
  const rs = summarizeRevisions(input.revisions, input.hardwareChanges);
  const blockers: string[] = [];
  const warnings: string[] = [];
  const nextActions: string[] = [];
  if (rs.blocked > 0) blockers.push(`${rs.blocked} revision(s) marked blocked.`);
  let score = 0;
  let explanation = "No current revision.";
  if (!rev) {
    warnings.push("No current hardware revision exists.");
    nextActions.push("Create the current hardware revision (e.g. Rev 0.1).");
    score = 20;
  } else {
    const hasSnapshot = !!rev.snapshot;
    const hasChangeLog = input.hardwareChanges.length > 0;
    const hasReleaseNotes = rev.releaseNotes.trim().length > 0;
    score = 40 + (hasSnapshot ? 20 : 0) + (hasChangeLog ? 15 : 0) + (hasReleaseNotes ? 25 : 0);
    if (!hasChangeLog) { warnings.push("Revision exists but has no change log."); nextActions.push("Record change requests against the current revision."); }
    if (!hasReleaseNotes) { warnings.push("No release notes generated for the current revision."); nextActions.push(`Generate release notes for ${rev.revisionCode}.`); }
    explanation = `${rev.revisionCode}: snapshot ${hasSnapshot ? "yes" : "no"}, release notes ${hasReleaseNotes ? "yes" : "no"}.`;
  }
  if (rs.unverifiedChanges > 0) warnings.push(`${rs.unverifiedChanges} implemented change(s) not verified.`);
  const status = statusFromScore(score, blockers, !!rev);
  return cat("revision_control", score, status, blockers, warnings, nextActions, explanation);
}

function expertFeedbackCategory(input: CockpitInput): EngineeringReadinessCategory {
  const fb = summarizeFeedback(input.expertFeedbackItems, input.expertActions);
  const hasSession = input.expertReviewSessions.length > 0 || input.expertFeedbackItems.length > 0;
  const blockers: string[] = [];
  const warnings: string[] = [];
  const nextActions: string[] = [];
  if (!hasSession) {
    return cat("expert_feedback", 0, "not_started", [], ["No expert review session or feedback yet."], ["Export the expert-review pack and run a review; then import the feedback."], "No expert review has happened yet.");
  }
  const untriaged = fb.byStatus.new;
  if (fb.unresolvedCritical > 0) { blockers.push(`${fb.unresolvedCritical} unresolved critical expert feedback item(s).`); nextActions.push("Resolve, defer with rationale, or accept the critical expert feedback."); }
  if (untriaged > 0) { warnings.push(`${untriaged} feedback item(s) still untriaged.`); nextActions.push("Triage the imported expert feedback."); }
  const score = clamp(100 - fb.unresolvedMajorOrCritical * 18 - untriaged * 6 - fb.openActions * 3);
  const status = statusFromScore(score, blockers, true);
  return cat("expert_feedback", score, status, blockers, warnings, nextActions, `${fb.total} feedback item(s); ${fb.unresolvedMajorOrCritical} major+ unresolved.`);
}

function fmeaCategory(input: CockpitInput): EngineeringReadinessCategory {
  const fr = computeFmeaReadiness(input.fmeaItems);
  const summary = summarizeFmea(input.fmeaItems);
  const blockers: string[] = [];
  const warnings: string[] = [];
  const nextActions: string[] = [];
  if (input.fmeaItems.length === 0) {
    return cat("fmea", 0, "not_started", [], ["No FMEA items yet."], ["Seed the hardware FMEA and score the top failure modes."], "No FMEA captured yet.");
  }
  if (fr.criticalOpen > 0 && summary.dueBeforePcb > 0) {
    blockers.push(`${fr.criticalOpen} unresolved critical failure mode(s), ${summary.dueBeforePcb} due before PCB.`);
    nextActions.push("Add mitigations to the critical FMEA items due before PCB.");
  } else if (fr.criticalOpen > 0) {
    blockers.push(`${fr.criticalOpen} unresolved critical failure mode(s).`);
    nextActions.push("Mitigate the unresolved critical FMEA items.");
  }
  if (fr.unmitigated > 0) warnings.push(`${fr.unmitigated} high/critical item(s) still need mitigation.`);
  if (fr.noTest > 0) warnings.push(`${fr.noTest} item(s) have no test coverage.`);
  const status = statusFromScore(fr.score, blockers, true);
  return cat("fmea", fr.score, status, blockers, warnings, nextActions, fr.label);
}

function electricalCategory(input: CockpitInput): EngineeringReadinessCategory {
  const er = computeElectricalReadiness({
    assumptions: input.electricalAssumptions,
    consumers: input.powerConsumers,
    railName: DEFAULT_RAIL_NAME,
    voltage: DEFAULT_RAIL_VOLTAGE,
    regulatorInput: input.regulatorInput,
    batteryInput: input.batteryInput,
    i2cInput: input.i2cInput,
    adcInput: input.adcInput,
    ledInput: input.ledInput,
  });
  const blockers: string[] = [];
  const warnings: string[] = [];
  const nextActions: string[] = [];
  if (!er.hasCurrentBudget) { blockers.push("No regulator/current budget assumptions captured."); nextActions.push("Add the ESP32 + sensor current consumers and the regulator assumptions."); }
  if (er.critical > 0) { blockers.push(`${er.critical} critical electrical issue(s).`); nextActions.push("Resolve the critical electrical budget issues before PCB."); }
  if (er.warnings > 0) warnings.push(`${er.warnings} electrical warning(s) (assumptions, not facts).`);
  const status = statusFromScore(er.score, blockers, input.powerConsumers.length > 0);
  return cat("electrical_budget", er.score, status, blockers, warnings, nextActions, er.label);
}

function mechanicalCategory(input: CockpitInput): EngineeringReadinessCategory {
  const mr = computeMechanicalReadiness(input.enclosureConcept, input.mechanicalConstraints, input.project);
  const blockers: string[] = [];
  const warnings: string[] = [];
  const nextActions: string[] = [];
  if (mr.critical > 0) { blockers.push(`${mr.critical} critical mechanical gap(s) (e.g. airflow / antenna clearance).`); nextActions.push("Resolve the critical enclosure gaps (temp/RH airflow, antenna clearance)."); }
  if (mr.warnings > 0) warnings.push(`${mr.warnings} mechanical plan(s) still missing (e.g. optical exposure).`);
  if (mr.openMust > 0) warnings.push(`${mr.openMust} must mechanical constraint(s) open.`);
  const status = statusFromScore(mr.score, blockers, true);
  return cat("mechanical_enclosure", mr.score, status, blockers, warnings, nextActions, mr.label);
}

function sensorQualityCategory(input: CockpitInput): EngineeringReadinessCategory {
  const sr = computeSensorQualityReadiness({
    project: input.project,
    telemetryContract: input.telemetryContract,
    procedures: input.calibrationProcedures,
    rules: input.dataQualityRules,
    plausibilityRanges: input.plausibilityRanges,
    trustStates: input.sensorTrustStates,
  });
  const blockers: string[] = [];
  const warnings: string[] = [];
  const nextActions: string[] = [];
  if (sr.criticalOrError > 0) { blockers.push(`${sr.criticalOrError} sensor data-quality gap(s) (missing calibration/test procedures).`); nextActions.push("Add calibration and data-quality rules for soil / temp / RH signals."); }
  if (sr.warnings > 0) warnings.push(`${sr.warnings} sensor(s) still need a calibration/plausibility plan.`);
  if (sr.uncalibrated > 0) warnings.push(`${sr.uncalibrated} sensor(s) marked uncalibrated.`);
  const status = statusFromScore(sr.score, blockers, true);
  return cat("sensor_quality", sr.score, status, blockers, warnings, nextActions, sr.label);
}

function bringupCategory(input: CockpitInput): EngineeringReadinessCategory {
  const br = computeBringupReadiness(input.prototypeDevices, input.bringupRuns, input.bringupIssues);
  const hasChecklist = input.bringupChecklist.length > 0;
  const blockers: string[] = [];
  const warnings: string[] = [];
  const nextActions: string[] = [];
  if (br.criticalIssues > 0) { blockers.push(`${br.criticalIssues} unresolved critical bring-up issue(s).`); nextActions.push("Resolve the critical bring-up issues before greenhouse/pilot use."); }
  if (br.activeDevices === 0) {
    warnings.push("No physical devices registered yet.");
    if (hasChecklist) nextActions.push("Keep the bring-up checklist ready before boards arrive.");
    else nextActions.push("Prepare the bring-up checklist and device registry template before boards arrive.");
    const score = hasChecklist ? 45 : 20;
    const status: EngineeringReadinessStatus = br.criticalIssues > 0 ? "blocked" : hasChecklist ? "developing" : "weak";
    return cat("bringup", score, status, blockers, warnings, nextActions, "No boards yet — preparing bring-up.");
  }
  const status = statusFromScore(br.score, blockers, true);
  return cat("bringup", br.score, status, blockers, warnings, nextActions, br.label);
}

function complianceCategory(input: CockpitInput): EngineeringReadinessCategory {
  const signals = deriveComplianceSignals({
    blocks: input.project.blocks.map((b) => ({ id: b.id, name: b.name, category: b.category, status: b.status })),
    ipTarget: input.enclosureConcept.ipTarget,
    materialAssumption: input.enclosureConcept.materialAssumption,
    powerAdapterSupplied: false,
    pilotOrCommercialIntent: true,
  });
  const cr = computeComplianceReadiness({ areas: input.complianceAreas, checklist: input.complianceChecklist, risks: input.complianceRisks, signals });
  const blockers: string[] = [];
  const warnings: string[] = [];
  const nextActions: string[] = [];
  if (cr.criticalWarnings > 0) { blockers.push(`${cr.criticalWarnings} compliance warning(s) — forbidden feature or missing compliance path.`); nextActions.push("Address the critical compliance warnings (e.g. mains/relay/battery) before proceeding."); }
  if (cr.notStartedRelevant > 0) warnings.push(`${cr.notStartedRelevant} relevant compliance area(s) not started.`);
  // Awareness-only: never mark review_ready to avoid implying compliance is achieved.
  const started = cr.addressedAreas > 0;
  let status: EngineeringReadinessStatus = cr.criticalWarnings > 0 ? "blocked" : !started ? "not_started" : "developing";
  const score = Math.min(cr.score, 60);
  if (status === "developing" && score < 20) status = "weak";
  return cat("compliance_precheck", score, status, blockers, warnings, nextActions, `${cr.label} (awareness only — never a compliance claim).`);
}

// ---------- overall categories ----------

interface Requirement {
  label: string;
  ok: boolean;
  critical: boolean;
}

function overallFrom(id: ReadinessCategoryId, reqs: Requirement[], hasStopGate: boolean, explanation: string): EngineeringReadinessCategory {
  const passed = reqs.filter((r) => r.ok).length;
  const failedCritical = reqs.filter((r) => !r.ok && r.critical);
  const blockers = failedCritical.map((r) => `${r.label} is not ready.`);
  if (hasStopGate) blockers.push("A stop gate is active (unresolved blocker in a required area).");
  const score = reqs.length ? clamp((passed / reqs.length) * 100) : 0;
  const nextActions = reqs.filter((r) => !r.ok).slice(0, 4).map((r) => `Complete: ${r.label}.`);
  const warnings = reqs.filter((r) => !r.ok && !r.critical).map((r) => `${r.label} not yet ready.`);
  const status = statusFromScore(score, blockers, true);
  return cat(id, score, status, blockers, warnings, nextActions, explanation);
}

// ---------- main ----------

export function computeEngineeringCockpit(input: CockpitInput): {
  categories: EngineeringReadinessCategory[];
  revision: RevisionStatusView;
} {
  const cockpit = computeCockpitReadiness(cockpitDepsOf(input));
  const find = (id: OldCategoryId) => cockpit.categories.find((c) => c.category === id);

  const architecture = adapt("architecture", find("architecture"), "Core hardware blocks + validation.");
  const validationRules = adapt("validation_rules", find("validation"), "Electrical validation findings.");
  const componentMapping = adapt("component_mapping", find("component_mapping"), "Critical component selection.");
  const edaExport = adapt("eda_export", find("eda_export"), "EDA symbol/footprint mapping + SKiDL/KiCad handoff.");
  const pcbConstraints = adapt("pcb_constraints", find("pcb_constraints"), "PCB layout constraints.");
  const firmware = adapt("firmware", find("firmware"), "Firmware skeleton + pin map.");
  const telemetryContract = adapt("telemetry_contract", find("telemetry"), "Backend telemetry contract.");
  const testPlan = adapt("test_plan", find("testing"), "Prototype test plan coverage.");
  const pilotPack = adapt("pilot_pack", find("pilot_pack"), "Pilot manufacturing pack draft.");

  const traceability = traceabilityCategory(input);
  const revisionControl = revisionControlCategory(input);
  const expertFeedback = expertFeedbackCategory(input);
  const electrical = electricalCategory(input);
  const mechanical = mechanicalCategory(input);
  const sensorQuality = sensorQualityCategory(input);
  const fmea = fmeaCategory(input);
  const bringup = bringupCategory(input);
  const compliance = complianceCategory(input);

  const moduleCats = [
    architecture, validationRules, traceability, revisionControl, expertFeedback, componentMapping,
    edaExport, pcbConstraints, electrical, mechanical, sensorQuality, firmware, telemetryContract,
    testPlan, fmea, bringup, pilotPack, compliance,
  ];

  const notBlocked = (c: EngineeringReadinessCategory) => c.status !== "blocked";
  const started = (c: EngineeringReadinessCategory) => c.status !== "not_started";
  const forbiddenPresent = architecture.blockers.some((b) => /Excluded feature|forbidden/i.test(b));

  // Overall expert-review readiness.
  const expertReview = overallFrom("overall_expert_review_readiness", [
    { label: "Architecture with no critical validation issues", ok: notBlocked(architecture) && notBlocked(validationRules), critical: true },
    { label: "Traceability with no critical gaps", ok: notBlocked(traceability), critical: true },
    { label: "Component mapping report", ok: started(componentMapping), critical: false },
    { label: "PCB layout constraints", ok: started(pcbConstraints), critical: false },
    { label: "FMEA top risks captured", ok: started(fmea) && notBlocked(fmea), critical: true },
    { label: "Electrical assumptions", ok: electrical.blockers.length === 0, critical: false },
    { label: "Mechanical constraints", ok: started(mechanical), critical: false },
    { label: "Expert review questions", ok: input.project.reviewQuestions.length > 0, critical: false },
    { label: "Current revision release notes", ok: revisionControl.status === "review_ready", critical: false },
  ], false, "Everything an electronics engineer needs to review the design.");

  // Overall PCB-prep readiness.
  const pcbPrep = overallFrom("overall_pcb_prep_readiness", [
    { label: "Expert feedback resolved / clear", ok: notBlocked(expertFeedback), critical: true },
    { label: "Critical components selected or assigned", ok: notBlocked(componentMapping), critical: true },
    { label: "PCB layout constraints", ok: started(pcbConstraints), critical: false },
    { label: "Electrical budget", ok: notBlocked(electrical), critical: true },
    { label: "No forbidden features", ok: !forbiddenPresent, critical: true },
    { label: "No unresolved critical FMEA due before PCB", ok: notBlocked(fmea), critical: true },
    { label: "Test points present", ok: input.project.testPoints.length > 0, critical: false },
  ], forbiddenPresent, "Draft inputs an engineer needs before starting PCB layout — not a manufacturing release.");

  // Overall prototype-prep readiness.
  const prototype = overallFrom("overall_prototype_readiness", [
    { label: "Firmware skeleton", ok: started(firmware), critical: false },
    { label: "Telemetry contract", ok: started(telemetryContract), critical: false },
    { label: "Test plan", ok: started(testPlan), critical: false },
    { label: "Bring-up checklist", ok: input.bringupChecklist.length > 0, critical: false },
    { label: "Device registry template", ok: input.prototypeDevices.length > 0, critical: false },
  ], false, "Software/test artifacts to prepare while boards are being made.");

  // Overall pilot-prep readiness.
  const anyStopGate = [architecture, validationRules, componentMapping, electrical, fmea, bringup, compliance].some((c) => c.status === "blocked");
  const pilotPrep = overallFrom("overall_pilot_prep_readiness", [
    { label: "Pilot pack draft", ok: started(pilotPack), critical: false },
    { label: "QA checklist / bring-up status", ok: notBlocked(bringup) && input.bringupChecklist.length > 0, critical: true },
    { label: "Device registry", ok: input.prototypeDevices.length > 0, critical: false },
    { label: "Greenhouse tests planned/passed", ok: computeBringupReadiness(input.prototypeDevices, input.bringupRuns, input.bringupIssues).greenhouseReady > 0, critical: false },
    { label: "Compliance pre-check awareness", ok: compliance.status !== "not_started" && notBlocked(compliance), critical: true },
    { label: "No active stop gates", ok: !anyStopGate, critical: true },
  ], anyStopGate, "Draft pilot-prep readiness — never a manufacturing sign-off.");

  const rev = currentRevision(input.revisions, input.currentRevisionId);
  const rs = summarizeRevisions(input.revisions, input.hardwareChanges);
  const revision: RevisionStatusView = {
    hasRevision: !!rev,
    revisionCode: rev?.revisionCode ?? "—",
    name: rev?.name ?? "No revision",
    status: rev?.status ?? "none",
    hasSnapshot: !!rev?.snapshot,
    hasReleaseNotes: (rev?.releaseNotes.trim().length ?? 0) > 0,
    openChanges: rs.openChanges,
    unverifiedChanges: rs.unverifiedChanges,
  };

  return { categories: [...moduleCats, expertReview, pcbPrep, prototype, pilotPrep], revision };
}

// ---------- top risks ----------

function severityRank(s: string): number {
  return { critical: 4, high: 3, medium: 2, low: 1 }[s] ?? 0;
}

function buildTopRisks(input: CockpitInput): CockpitTopRisk[] {
  const out: CockpitTopRisk[] = [];
  for (const f of sortByRpn(input.fmeaItems).filter((i) => i.criticality === "critical" || i.criticality === "high").slice(0, 5)) {
    out.push({ id: f.id, title: `${f.fmeaCode}: ${f.failureMode}`, severity: f.criticality, source: "FMEA" });
  }
  for (const r of [...input.project.risks].sort((a, b) => severityRank(b.severity) - severityRank(a.severity)).slice(0, 5)) {
    out.push({ id: r.id, title: r.title, severity: r.severity, source: "Risk register" });
  }
  return out
    .sort((a, b) => severityRank(b.severity) - severityRank(a.severity))
    .slice(0, 6);
}

// ---------- top-level aggregator ----------

/** Compute the full engineering cockpit view (categories + blockers + actions + risks). */
export function computeCockpit(input: CockpitInput): EngineeringCockpit {
  const { categories, revision } = computeEngineeringCockpit(input);
  const byId = Object.fromEntries(
    READINESS_CATEGORY_IDS.map((id) => [id, categories.find((c) => c.id === id)!]),
  ) as Record<ReadinessCategoryId, EngineeringReadinessCategory>;
  const blockers = computeEngineeringBlockers(categories, input);
  const nextActions = computeNextHardwareActions(categories, blockers, input);
  const topRisks = buildTopRisks(input);
  return {
    categories,
    byId,
    overallExpertReview: byId.overall_expert_review_readiness,
    overallPcbPrep: byId.overall_pcb_prep_readiness,
    overallPrototype: byId.overall_prototype_readiness,
    overallPilotPrep: byId.overall_pilot_prep_readiness,
    blockers,
    nextActions,
    topRisks,
    revision,
  };
}
