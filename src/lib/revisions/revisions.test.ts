import { describe, expect, it } from "vitest";
import { createDefaultBloomiiProject } from "@/data/defaultProject";
import { buildComponentLibrary, buildComponentMappings } from "@/lib/components";
import { DEFAULT_PCB_BOARD, buildPcbConstraints } from "@/lib/pcb";
import { buildDefaultFirmwareConfig } from "@/lib/firmware";
import { buildDefaultTelemetryContract } from "@/lib/telemetry";
import { buildDefaultTestPlan } from "@/lib/testing";
import { buildDefaultPilotPack } from "@/lib/pilot";
import { buildDefaultBloomiiRequirements } from "@/lib/traceability";
import {
  DEFAULT_CURRENT_REVISION_ID,
  buildDefaultBloomiiRevisions,
  buildSnapshot,
  createRevisionFromProject,
  diffSnapshots,
  evaluateAllGates,
  evaluateExpertReviewReadiness,
  exportChangeLogCsv,
  exportRevisionDiffMarkdown,
  exportRevisionHistoryMarkdown,
  generateReleaseNotes,
  nextChangeCode,
  newChangeRequest,
  type RevisionDeps,
} from "./index";

function deps(): RevisionDeps {
  const project = createDefaultBloomiiProject();
  const componentLibrary = buildComponentLibrary();
  return {
    project,
    componentLibrary,
    componentMappings: buildComponentMappings(project, componentLibrary),
    pcbConstraints: buildPcbConstraints(project),
    pcbBoard: { ...DEFAULT_PCB_BOARD },
    firmwareConfig: buildDefaultFirmwareConfig(project),
    telemetryContract: buildDefaultTelemetryContract(project),
    testPlan: buildDefaultTestPlan(project),
    pilotPack: buildDefaultPilotPack(project),
    requirements: buildDefaultBloomiiRequirements(),
    traceabilityLinks: [],
  };
}

describe("default revision ladder", () => {
  it("is deterministic with the expected literal ids", () => {
    const a = buildDefaultBloomiiRevisions();
    const b = buildDefaultBloomiiRevisions();
    expect(a).toEqual(b);
    expect(a.map((r) => r.id)).toEqual(["rev_0_0", "rev_0_1", "rev_0_2", "rev_0_3", "rev_0_4", "rev_0_5"]);
    expect(a.map((r) => r.revisionCode)).toEqual(["REV-0.0", "REV-0.1", "REV-0.2", "REV-0.3", "REV-0.4", "REV-0.5"]);
    expect(DEFAULT_CURRENT_REVISION_ID).toBe("rev_0_1");
  });

  it("chains parents and keeps later revisions conservative (draft)", () => {
    const revs = buildDefaultBloomiiRevisions();
    expect(revs[0].parentRevisionId).toBeNull();
    expect(revs[3].parentRevisionId).toBe("rev_0_2");
    expect(revs.filter((r) => r.status === "draft").length).toBe(5);
    expect(revs.find((r) => r.id === "rev_0_1")!.status).toBe("in_review");
  });
});

describe("snapshot + create", () => {
  it("captures a deep snapshot of the design", () => {
    const snap = buildSnapshot(deps());
    expect(snap.blocks.length).toBeGreaterThan(0);
    expect(snap.projectSummary.blockCount).toBe(snap.blocks.length);
    expect(snap.requirements.length).toBeGreaterThan(0);
    expect(Array.isArray(snap.validationResults)).toBe(true);
  });

  it("creates a revision with a snapshot", () => {
    const rev = createRevisionFromProject(deps(), { revisionCode: "REV-0.9", name: "Test", revisionType: "schematic_draft" });
    expect(rev.snapshot).not.toBeNull();
    expect(rev.status).toBe("draft");
    expect(rev.linkedRequirementIds.length).toBeGreaterThan(0);
  });
});

describe("diff engine", () => {
  it("detects a soil ADC pin change as a firmware/test impact", () => {
    const a = buildSnapshot(deps());
    const d2 = deps();
    d2.project.pinMap = d2.project.pinMap.map((p) => (p.id === "pin_adc" ? { ...p, mcuPin: "GPIO32" } : p));
    const b = buildSnapshot(d2);
    const diff = diffSnapshots(a, b, { fromRevisionId: "a", toRevisionId: "b", fromCode: "REV-0.1", toCode: "REV-0.2" });
    expect(diff.impactWarnings.some((w) => w.title.includes("Soil ADC pin"))).toBe(true);
    expect(diff.affectsFirmware).toBe(true);
  });

  it("flags an added automation block as a critical scope violation", () => {
    const a = buildSnapshot(deps());
    const d2 = deps();
    d2.project.blocks = [
      ...d2.project.blocks,
      { id: "relay_out", name: "Relay Automation Output", category: "user_output", status: "required", priority: "must", zone: "power", x: 0, y: 0, width: 100, height: 60, ports: [], candidateComponents: [], riskLevel: "low", layoutHints: [], schematicHints: [], validationTags: [] },
    ];
    const b = buildSnapshot(d2);
    const diff = diffSnapshots(a, b, { fromRevisionId: "a", toRevisionId: "b", fromCode: "REV-0.1", toCode: "REV-0.2" });
    expect(diff.criticalChanges.length).toBeGreaterThan(0);
    expect(diff.affectsPilotReadiness).toBe(true);
  });

  it("classifies a block deferral into the deferred bucket", () => {
    const a = buildSnapshot(deps());
    const d2 = deps();
    d2.project.blocks = d2.project.blocks.map((b) => (b.id === "light_sensor" ? { ...b, status: "deferred" as const } : b));
    const b = buildSnapshot(d2);
    const diff = diffSnapshots(a, b, { fromRevisionId: "a", toRevisionId: "b", fromCode: "REV-0.1", toCode: "REV-0.2" });
    expect(diff.deferred.some((e) => e.targetId === "light_sensor")).toBe(true);
  });
});

describe("readiness gates", () => {
  it("evaluates the expert-review gate with five checks", () => {
    const d = deps();
    const revs = buildDefaultBloomiiRevisions();
    const gate = evaluateExpertReviewReadiness(d, revs[1], []);
    expect(gate.items.length).toBe(5);
    expect(typeof gate.canApprove).toBe("boolean");
  });

  it("returns all three gates", () => {
    const d = deps();
    const revs = buildDefaultBloomiiRevisions();
    const gates = evaluateAllGates(d, revs[1], []);
    expect(gates.map((g) => g.gate)).toEqual(["approved_for_expert_review", "approved_for_pcb_quote", "pilot_candidate"]);
  });
});

describe("change codes + exports", () => {
  it("increments change codes", () => {
    const c1 = newChangeRequest("rev_0_1", []);
    expect(c1.changeCode).toBe("CHG-001");
    expect(nextChangeCode([c1])).toBe("CHG-002");
  });

  it("renders history, change log CSV and release notes", () => {
    const d = deps();
    const revs = buildDefaultBloomiiRevisions();
    const change = newChangeRequest("rev_0_1", [], { title: "Pick regulator", reason: "expert_feedback", riskReduced: "Brownout risk" });
    revs[1].changeIds.push(change.id);
    const history = exportRevisionHistoryMarkdown(revs, [change]);
    expect(history).toContain("# Bloomii Hardware Revision History");
    expect(history).toContain("REV-0.1");
    const csv = exportChangeLogCsv([change]);
    expect(csv.split("\r\n")[0]).toContain("Change code");
    const notes = generateReleaseNotes(revs[1], [change], evaluateAllGates(d, revs[1], [change]));
    expect(notes).toContain("## Readiness status");
    const a = buildSnapshot(d);
    const diffMd = exportRevisionDiffMarkdown(diffSnapshots(a, a, { fromRevisionId: "a", toRevisionId: "a", fromCode: "REV-0.1", toCode: "REV-0.1" }));
    expect(diffMd).toContain("Revision diff");
  });
});
