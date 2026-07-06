import type { Project } from "@/types/schema";
import { validateProject, summarizeValidation } from "@/lib/validation";
import type { ComponentLibraryEntry, ComponentMapping } from "@/lib/components";
import { mappingForBlock } from "@/lib/components";
import type { PcbBoardConfig, PcbConstraint } from "@/lib/pcb";
import type { FirmwareConfig } from "@/lib/firmware";
import type { TelemetryContract } from "@/lib/telemetry";
import type { TestPlan } from "@/lib/testing";
import { summarizeTestPlan } from "@/lib/testing";
import type { PilotDeps, PilotPack } from "@/lib/pilot";
import { blockingGates, computePilotReadiness, evaluateRiskGates } from "@/lib/pilot";
import type { HardwareRequirement, TraceabilityContext, TraceabilityLink } from "@/lib/traceability";
import { computeCoverageSummary } from "@/lib/traceability";
import { genId, nowIso } from "@/data/ids";
import type {
  HardwareChange,
  HardwareRevision,
  ReadinessGateResult,
  RevisionSnapshot,
  RevisionStatus,
  RevisionType,
} from "./revisionTypes";

/** Everything the revision manager reads from the store to snapshot / evaluate. */
export interface RevisionDeps {
  project: Project;
  componentLibrary: ComponentLibraryEntry[];
  componentMappings: ComponentMapping[];
  pcbConstraints: PcbConstraint[];
  pcbBoard: PcbBoardConfig;
  firmwareConfig: FirmwareConfig;
  telemetryContract: TelemetryContract;
  testPlan: TestPlan;
  pilotPack: PilotPack;
  requirements: HardwareRequirement[];
  traceabilityLinks: TraceabilityLink[];
}

const CRITICAL_BLOCKS = ["esp32", "usb_power", "regulator", "soil_connector"];

function clone<T>(value: T): T {
  return structuredClone(value);
}

function pilotDepsOf(deps: RevisionDeps): PilotDeps {
  return {
    project: deps.project,
    componentLibrary: deps.componentLibrary,
    componentMappings: deps.componentMappings,
    pcbConstraints: deps.pcbConstraints,
    firmwareConfig: deps.firmwareConfig,
    telemetryContract: deps.telemetryContract,
    testPlan: deps.testPlan,
  };
}

function traceCtxOf(deps: RevisionDeps): TraceabilityContext {
  return {
    project: deps.project,
    telemetryContract: deps.telemetryContract,
    testPlan: deps.testPlan,
    pcbConstraints: deps.pcbConstraints,
  };
}

// ---------- snapshot ----------

/** Build a deterministic, deep-cloned snapshot of the current design + subsystem summaries. */
export function buildSnapshot(deps: RevisionDeps): RevisionSnapshot {
  const { project } = deps;
  const validationResults = validateProject(project);
  const pilotReadiness = computePilotReadiness(pilotDepsOf(deps), deps.pilotPack);
  const gates = evaluateRiskGates(pilotDepsOf(deps), deps.pilotPack.riskGates);
  const stopGates = gates.filter((g) => g.status === "stop").length;

  return {
    projectSummary: {
      projectName: project.projectName,
      revision: project.revision,
      lifecycleStage: project.lifecycleStage,
      blockCount: project.blocks.length,
      activeBlockCount: project.blocks.filter((b) => b.status !== "excluded").length,
      excludedBlockCount: project.blocks.filter((b) => b.status === "excluded").length,
      netCount: project.nets.length,
      bomCount: project.bom.length,
      hardExclusions: [...project.hardExclusions],
    },
    blocks: clone(project.blocks),
    nets: clone(project.nets),
    components: clone(project.components),
    powerRails: clone(project.powerRails),
    connectors: [...project.connectors],
    pinMap: clone(project.pinMap),
    testPoints: clone(project.testPoints),
    bom: clone(project.bom),
    pcbConstraints: clone(deps.pcbConstraints),
    firmwareConfig: clone(deps.firmwareConfig),
    telemetryContract: clone(deps.telemetryContract),
    testPlanSummary: summarizeTestPlan(deps.testPlan),
    pilotPackSummary: {
      readinessTotal: pilotReadiness.total,
      canBenchRun: pilotReadiness.canBenchRun,
      canPilot: pilotReadiness.canPilot,
      stopGates,
    },
    validationResults,
    requirements: clone(deps.requirements),
    risks: clone(project.risks),
    fmeaItems: [],
    decisions: clone(project.decisions),
  };
}

// ---------- create ----------

export interface CreateRevisionInput {
  revisionCode: string;
  name: string;
  description?: string;
  revisionType: RevisionType;
  status?: RevisionStatus;
  parentRevisionId?: string | null;
  createdBy?: string;
}

/** Create a new revision, snapshotting the current design state. */
export function createRevisionFromProject(deps: RevisionDeps, input: CreateRevisionInput): HardwareRevision {
  const now = nowIso();
  return {
    id: genId("rev"),
    revisionCode: input.revisionCode,
    name: input.name,
    description: input.description ?? "",
    revisionType: input.revisionType,
    status: input.status ?? "draft",
    createdAt: now,
    updatedAt: now,
    createdBy: input.createdBy ?? "Founder",
    parentRevisionId: input.parentRevisionId ?? null,
    snapshot: buildSnapshot(deps),
    changeIds: [],
    linkedExpertFeedbackIds: [],
    linkedRiskIds: deps.project.risks.map((r) => r.id),
    linkedFmeaItemIds: [],
    linkedTestCaseIds: [],
    linkedRequirementIds: deps.requirements.map((r) => r.id),
    linkedDecisionIds: deps.project.decisions.map((d) => d.id),
    releaseNotes: "",
    knownIssues: [],
    approvalNotes: "",
    manufacturingNotes: "",
  };
}

// ---------- change requests ----------

export function nextChangeCode(existing: HardwareChange[]): string {
  const nums = existing
    .map((c) => /^CHG-(\d+)$/.exec(c.changeCode)?.[1])
    .filter((x): x is string => !!x)
    .map((x) => parseInt(x, 10));
  const next = (nums.length ? Math.max(...nums) : 0) + 1;
  return `CHG-${String(next).padStart(3, "0")}`;
}

export function newChangeRequest(revisionId: string, existing: HardwareChange[], patch: Partial<HardwareChange> = {}): HardwareChange {
  const now = nowIso();
  return {
    id: genId("chg"),
    changeCode: nextChangeCode(existing),
    title: patch.title ?? "New change request",
    description: patch.description ?? "",
    changeType: patch.changeType ?? "modified",
    reason: patch.reason ?? "founder_decision",
    affectedArtifactTypes: patch.affectedArtifactTypes ?? [],
    affectedIds: patch.affectedIds ?? [],
    beforeSummary: patch.beforeSummary ?? "",
    afterSummary: patch.afterSummary ?? "",
    riskReduced: patch.riskReduced ?? "",
    riskIntroduced: patch.riskIntroduced ?? "",
    requirementsAffected: patch.requirementsAffected ?? [],
    testsAffected: patch.testsAffected ?? [],
    expertFeedbackIds: patch.expertFeedbackIds ?? [],
    status: patch.status ?? "proposed",
    verificationMethod: patch.verificationMethod ?? "",
    verificationStatus: patch.verificationStatus ?? "not_verified",
    notes: patch.notes ?? "",
    createdAt: now,
    updatedAt: now,
    revisionId,
    critical: patch.critical,
  };
}

// ---------- readiness gates ----------

function testStatus(deps: RevisionDeps, id: string): string | undefined {
  return deps.testPlan.testCases.find((c) => c.id === id)?.status;
}

/** REV can be approved_for_expert_review. */
export function evaluateExpertReviewReadiness(deps: RevisionDeps, revision: HardwareRevision, changes: HardwareChange[]): ReadinessGateResult {
  void changes;
  const counts = summarizeValidation(validateProject(deps.project));
  const trace = computeCoverageSummary(deps.requirements, traceCtxOf(deps), deps.traceabilityLinks);
  const items = [
    { id: "no_critical_validation", label: "No critical validation issues", passed: counts.critical === 0, detail: `${counts.critical} critical, ${counts.error} error` },
    { id: "no_uncovered_must", label: "No uncovered must requirements", passed: trace.mustUncovered === 0, detail: `${trace.mustUncovered} must requirement(s) uncovered` },
    { id: "risk_register", label: "Risk register exists", passed: deps.project.risks.length > 0, detail: `${deps.project.risks.length} risk(s)` },
    { id: "review_questions", label: "Review questions exist", passed: deps.project.reviewQuestions.length > 0, detail: `${deps.project.reviewQuestions.length} question(s)` },
    { id: "known_issues", label: "Known issues documented", passed: revision.knownIssues.length > 0, detail: revision.knownIssues.length ? `${revision.knownIssues.length} documented` : "none documented" },
  ];
  return { gate: "approved_for_expert_review", label: "Approve for expert review", canApprove: items.every((i) => i.passed), items };
}

/** REV can be approved_for_pcb_quote. */
export function evaluatePcbQuoteReadiness(deps: RevisionDeps, revision: HardwareRevision, changes: HardwareChange[]): ReadinessGateResult {
  const openFeedback = changes.filter((c) => c.revisionId === revision.id && c.reason === "expert_feedback" && (c.status === "proposed" || c.status === "accepted"));
  const criticalUnmitigated = revision.snapshot?.fmeaItems.filter((f) => f.severity === "critical" && !f.mitigated) ?? [];
  const forbidden = validateProject(deps.project).filter((r) => r.id.startsWith("forbidden_"));
  const unmappedCritical = CRITICAL_BLOCKS.filter((id) => {
    if (!deps.project.blocks.some((b) => b.id === id)) return false;
    const m = mappingForBlock(deps.componentMappings, id);
    return !m?.selectedEntryId && !m?.manualOverride?.trim();
  });
  const items = [
    { id: "expert_addressed", label: "Expert review comments addressed or accepted", passed: openFeedback.length === 0, detail: openFeedback.length ? `${openFeedback.length} expert-feedback change(s) still open` : "no open expert-feedback changes" },
    { id: "critical_components", label: "Critical components selected or TODOs documented", passed: unmappedCritical.length === 0, detail: unmappedCritical.length ? `${unmappedCritical.join(", ")} still unmapped` : "critical blocks mapped or TODO'd" },
    { id: "pcb_constraints", label: "PCB constraints generated", passed: deps.pcbConstraints.length > 0, detail: `${deps.pcbConstraints.length} constraint(s)` },
    { id: "test_points", label: "Test points included", passed: deps.project.testPoints.length > 0, detail: `${deps.project.testPoints.length} test point(s)` },
    { id: "no_forbidden", label: "No forbidden MVP features", passed: forbidden.length === 0, detail: forbidden.length ? `${forbidden.length} forbidden feature(s) present` : "none" },
    { id: "fmea_mitigated", label: "No critical FMEA item lacks mitigation", passed: criticalUnmitigated.length === 0, detail: criticalUnmitigated.length ? `${criticalUnmitigated.length} unmitigated` : "no unmitigated critical FMEA items" },
    { id: "manufacturing_notes", label: "Manufacturing notes generated", passed: revision.manufacturingNotes.trim().length > 0, detail: revision.manufacturingNotes.trim() ? "present" : "missing" },
  ];
  return { gate: "approved_for_pcb_quote", label: "Approve for PCB quote", canApprove: items.every((i) => i.passed), items };
}

/** REV can be pilot_candidate. */
export function evaluatePilotCandidateReadiness(deps: RevisionDeps, revision: HardwareRevision): ReadinessGateResult {
  const bringupPassed = testStatus(deps, "tc_p_3v3") === "passed" && testStatus(deps, "tc_p_flash") === "passed";
  const greenhousePassed = testStatus(deps, "tc_g_7day") === "passed";
  const gates = evaluateRiskGates(pilotDepsOf(deps), deps.pilotPack.riskGates);
  const blocking = blockingGates(gates);
  const items = [
    { id: "bringup_passed", label: "First board bring-up passed", passed: bringupPassed, detail: bringupPassed ? "3V3 + flash passed" : "bring-up tests not passed" },
    { id: "greenhouse", label: "Greenhouse tests passed or limitations accepted", passed: greenhousePassed || revision.knownIssues.length > 0, detail: greenhousePassed ? "7-day run passed" : revision.knownIssues.length ? "known limitations accepted" : "not passed / no accepted limitations" },
    { id: "qa_checklist", label: "QA checklist exists", passed: deps.pilotPack.qaProcedure.length > 0, detail: `${deps.pilotPack.qaProcedure.length} QA step(s)` },
    { id: "device_registry", label: "Device registry exists", passed: deps.pilotPack.deviceRegistryPlan.length > 0, detail: `${deps.pilotPack.deviceRegistryPlan.length} registry field(s)` },
    { id: "no_stop_gates", label: "Pilot risk gates not in stop state", passed: blocking.length === 0, detail: blocking.length ? `${blocking.length} stop gate(s) active` : "no stop gates" },
  ];
  return { gate: "pilot_candidate", label: "Approve as pilot candidate", canApprove: items.every((i) => i.passed), items };
}

/** All three gate evaluations for the given revision. */
export function evaluateAllGates(deps: RevisionDeps, revision: HardwareRevision, changes: HardwareChange[]): ReadinessGateResult[] {
  return [
    evaluateExpertReviewReadiness(deps, revision, changes),
    evaluatePcbQuoteReadiness(deps, revision, changes),
    evaluatePilotCandidateReadiness(deps, revision),
  ];
}

// ---------- helpers ----------

export function currentRevision(revisions: HardwareRevision[], currentRevisionId: string): HardwareRevision | undefined {
  return revisions.find((r) => r.id === currentRevisionId) ?? revisions[revisions.length - 1];
}

export function changesForRevision(changes: HardwareChange[], revisionId: string): HardwareChange[] {
  return changes.filter((c) => c.revisionId === revisionId);
}

export interface RevisionSummary {
  total: number;
  blocked: number;
  deprecated: number;
  openChanges: number;
  unverifiedChanges: number;
}

export function summarizeRevisions(revisions: HardwareRevision[], changes: HardwareChange[]): RevisionSummary {
  return {
    total: revisions.length,
    blocked: revisions.filter((r) => r.status === "blocked").length,
    deprecated: revisions.filter((r) => r.status === "deprecated").length,
    openChanges: changes.filter((c) => c.status === "proposed" || c.status === "accepted").length,
    unverifiedChanges: changes.filter((c) => c.status === "implemented" && (c.verificationStatus === "not_verified" || c.verificationStatus === "failed")).length,
  };
}
