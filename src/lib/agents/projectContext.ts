/**
 * buildAgentProjectContext — assemble the read-only project snapshot that grounds
 * a cloud Hardware AI agent run. Shared by the Hardware AI Agents page and the
 * Agent Home surface so both send the backend an identical grounding context.
 *
 * Pure and structurally typed: it accepts only the slices it needs, so it can be
 * unit-tested without the full store.
 */

export interface AgentProjectContextInput {
  revisions: readonly { id: string; revisionCode: string; status: string }[];
  currentRevisionId: string | null;
  fmeaItems: readonly {
    fmeaCode: string;
    failureMode: string;
    criticality: string;
    subsystem: string;
    rpn: number;
    linkedTestCaseIds: readonly string[];
  }[];
  pcbConstraints: readonly { severity: string; status: string; category: string }[];
  componentMappings: readonly { blockId: string; selectedEntryId?: string | null; manualOverride?: string | null }[];
  expertFeedbackItems: readonly { severity: string; status: string }[];
  pilotPack: { riskGates: readonly { status: string; title: string }[]; readinessStatus: string };
  traceabilityRequirements: readonly { requirementCode: string; status: string }[];
  testPlan: { testCases: readonly { priority: string; status: string }[] };
  pastedFeedback?: string;
}

const RECOMMENDED_PCB_CATEGORIES = [
  "rf_antenna",
  "sensor_placement",
  "analog",
  "connector",
  "debug",
  "test_points",
] as const;

export function buildAgentProjectContext(input: AgentProjectContextInput): Record<string, unknown> {
  const {
    revisions,
    currentRevisionId,
    fmeaItems,
    pcbConstraints,
    componentMappings,
    expertFeedbackItems,
    pilotPack,
    traceabilityRequirements,
    testPlan,
    pastedFeedback,
  } = input;

  const currentRevision = revisions.find((r) => r.id === currentRevisionId);

  const topFmea = [...fmeaItems]
    .sort((a, b) => b.rpn - a.rpn)
    .slice(0, 8)
    .map((f) => ({
      code: f.fmeaCode,
      failureMode: f.failureMode,
      criticality: f.criticality,
      subsystem: f.subsystem,
      hasTest: f.linkedTestCaseIds.length > 0,
    }));

  const criticalPcb = pcbConstraints.filter((c) => c.severity === "critical" && c.status !== "accepted").length;
  const presentCategories = new Set(pcbConstraints.map((c) => c.category));
  const missingPcb = RECOMMENDED_PCB_CATEGORIES.filter((r) => !presentCategories.has(r));

  const unmappedCritical = componentMappings
    .filter((m) => !m.selectedEntryId && !(m.manualOverride && m.manualOverride.trim()))
    .map((m) => m.blockId);

  const unresolvedCritical = expertFeedbackItems.filter(
    (f) =>
      (f.severity === "critical" || f.severity === "major") &&
      f.status !== "verified" &&
      f.status !== "implemented" &&
      f.status !== "rejected" &&
      f.status !== "deferred",
  ).length;

  const blockingGates = pilotPack.riskGates.filter((g) => g.status === "stop").map((g) => ({ title: g.title }));

  const traceabilityGaps = traceabilityRequirements
    .filter((r) => r.status === "unsatisfied")
    .slice(0, 8)
    .map((r) => ({ requirementCode: r.requirementCode, gapType: "unsatisfied" }));

  return {
    currentRevision: currentRevision ? { code: currentRevision.revisionCode, status: currentRevision.status } : null,
    fmeaTopRisks: topFmea,
    pcbConstraints: { criticalCount: criticalPcb, missing: missingPcb },
    testPlan: {
      mustNotPassed: testPlan.testCases.filter((t) => t.priority === "must" && t.status !== "passed").length,
      totalCases: testPlan.testCases.length,
    },
    componentMapping: { unmappedCritical },
    expertFeedback: { unresolvedCritical, rawFeedbackText: pastedFeedback ?? "" },
    pilotPack: { blockingGates, readinessLabel: pilotPack.readinessStatus },
    traceabilityGaps,
    knowledgeGraph: {},
  };
}
