import { describe, it, expect } from "vitest";
import {
  buildProjectPulse,
  deriveAgentAvailability,
  QUICK_PROMPTS,
} from "@/lib/agentHome/pulse";
import { buildAgentProjectContext } from "@/lib/agents/projectContext";
import type { EngineeringCockpit, EngineeringBlocker, NextHardwareAction } from "@/lib/cockpit/cockpitTypes";

function blocker(id: string, severity: EngineeringBlocker["severity"]): EngineeringBlocker {
  return {
    id,
    title: `Blocker ${id}`,
    message: `Message ${id}`,
    section: "fmea",
    category: "fmea",
    severity,
    recommendation: `Fix ${id}`,
  };
}

function action(id: string, priority: NextHardwareAction["priority"]): NextHardwareAction {
  return {
    id,
    title: `Action ${id}`,
    whyItMatters: `Why ${id}`,
    section: "pcbConstraints",
    priority,
    estimatedStage: "before_expert_review",
    relatedBlockers: [],
    suggestedOutput: "note",
  };
}

function cockpit(over: Partial<EngineeringCockpit> = {}): EngineeringCockpit {
  const base = {
    overallExpertReview: {
      id: "overall_expert_review_readiness",
      title: "Overall Expert-Review Readiness",
      score: 42,
      status: "developing",
      blockers: [],
      warnings: [],
      nextActions: [],
      linkedSection: "cockpit",
      explanation: "",
    },
    blockers: [],
    nextActions: [],
    revision: {
      hasRevision: true,
      revisionCode: "Rev 0.1",
      name: "Sketch",
      status: "draft",
      hasSnapshot: false,
      hasReleaseNotes: false,
      openChanges: 0,
      unverifiedChanges: 0,
    },
    ...over,
  };
  return base as unknown as EngineeringCockpit;
}

describe("agentHome pulse", () => {
  it("ranks blockers by severity and caps to maxBlockers", () => {
    const c = cockpit({
      blockers: [blocker("m", "medium"), blocker("c", "critical"), blocker("h", "high")],
    });
    const pulse = buildProjectPulse({ projectName: "P", revision: "0.1", stageLabel: "prototype", cockpit: c, maxBlockers: 2 });
    expect(pulse.topBlockers.map((b) => b.id)).toEqual(["c", "h"]);
    expect(pulse.blockerCount).toBe(3);
    expect(pulse.topBlockers).toHaveLength(2);
  });

  it("ranks suggested actions by priority and caps to maxActions", () => {
    const c = cockpit({
      nextActions: [action("low", "low"), action("high", "high"), action("med", "medium")],
    });
    const pulse = buildProjectPulse({ projectName: "P", revision: "0.1", stageLabel: "prototype", cockpit: c, maxActions: 2 });
    expect(pulse.suggestedActions.map((a) => a.id)).toEqual(["high", "med"]);
  });

  it("carries readiness + identity fields", () => {
    const pulse = buildProjectPulse({ projectName: "Bloomii Main", revision: "0.1", stageLabel: "prototype", cockpit: cockpit() });
    expect(pulse.projectName).toBe("Bloomii Main");
    expect(pulse.revisionLabel).toBe("Rev 0.1");
    expect(pulse.revisionCode).toBe("Rev 0.1");
    expect(pulse.readinessScore).toBe(42);
    expect(pulse.readinessStatus).toBe("developing");
    expect(pulse.readinessLabel.length).toBeGreaterThan(0);
  });
});

describe("agentHome availability", () => {
  it("is cloud_off when disabled or no backend url", () => {
    expect(deriveAgentAvailability(false, "https://api", null)).toBe("cloud_off");
    expect(deriveAgentAvailability(true, "   ", null)).toBe("cloud_off");
  });
  it("is needs_sync when enabled but no cloud project id", () => {
    expect(deriveAgentAvailability(true, "https://api", null)).toBe("needs_sync");
  });
  it("is ready when enabled and synced", () => {
    expect(deriveAgentAvailability(true, "https://api", "cp_123")).toBe("ready");
  });
});

describe("agentHome quick prompts", () => {
  it("exposes the five expected prompts, each mapped to an agent", () => {
    expect(QUICK_PROMPTS).toHaveLength(5);
    const labels = QUICK_PROMPTS.map((q) => q.label);
    expect(labels).toContain("What should I do next?");
    expect(labels).toContain("Are we ready for expert review?");
    expect(labels).toContain("Explain the top blockers");
    expect(labels).toContain("Generate PCB designer pack");
    expect(labels).toContain("What is risky about this design?");
    for (const qp of QUICK_PROMPTS) {
      expect(qp.prompt.length).toBeGreaterThan(0);
      expect(qp.agentType.length).toBeGreaterThan(0);
      expect(qp.scope.length).toBeGreaterThan(0);
    }
  });
});

describe("buildAgentProjectContext", () => {
  const baseInput = {
    revisions: [{ id: "r1", revisionCode: "Rev 0.1", status: "draft" }],
    currentRevisionId: "r1",
    fmeaItems: [
      { fmeaCode: "F1", failureMode: "leak", criticality: "high", subsystem: "power", rpn: 120, linkedTestCaseIds: [] },
      { fmeaCode: "F2", failureMode: "short", criticality: "critical", subsystem: "power", rpn: 200, linkedTestCaseIds: ["t1"] },
    ],
    pcbConstraints: [
      { severity: "critical", status: "open", category: "analog" },
      { severity: "low", status: "accepted", category: "connector" },
    ],
    componentMappings: [
      { blockId: "b1", selectedEntryId: null, manualOverride: null },
      { blockId: "b2", selectedEntryId: "e1", manualOverride: null },
    ],
    expertFeedbackItems: [{ severity: "critical", status: "open" }],
    pilotPack: { riskGates: [{ status: "stop", title: "Gate A" }], readinessStatus: "draft" },
    traceabilityRequirements: [{ requirementCode: "REQ-1", status: "unsatisfied" }],
    testPlan: { testCases: [{ priority: "must", status: "open" }, { priority: "should", status: "passed" }] },
  };

  it("assembles the grounding snapshot with the expected shape", () => {
    const ctx = buildAgentProjectContext(baseInput) as Record<string, unknown>;
    expect(ctx.currentRevision).toEqual({ code: "Rev 0.1", status: "draft" });
    expect((ctx.fmeaTopRisks as unknown[]).length).toBe(2);
    // Highest RPN first
    expect((ctx.fmeaTopRisks as { code: string }[])[0].code).toBe("F2");
    expect((ctx.pcbConstraints as { criticalCount: number }).criticalCount).toBe(1);
    expect((ctx.componentMapping as { unmappedCritical: string[] }).unmappedCritical).toEqual(["b1"]);
    expect((ctx.expertFeedback as { unresolvedCritical: number }).unresolvedCritical).toBe(1);
    expect((ctx.pilotPack as { blockingGates: unknown[] }).blockingGates).toHaveLength(1);
    expect((ctx.traceabilityGaps as unknown[]).length).toBe(1);
    expect((ctx.testPlan as { mustNotPassed: number; totalCases: number })).toEqual({ mustNotPassed: 1, totalCases: 2 });
  });

  it("passes through pasted expert feedback text", () => {
    const ctx = buildAgentProjectContext({ ...baseInput, pastedFeedback: "check the RF" }) as Record<string, unknown>;
    expect((ctx.expertFeedback as { rawFeedbackText: string }).rawFeedbackText).toBe("check the RF");
  });
});
