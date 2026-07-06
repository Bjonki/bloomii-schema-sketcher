import type { Project } from "@/types/schema";
import type { TelemetryContract, TelemetryField } from "@/lib/telemetry";
import type { TestPlan, TestCase } from "@/lib/testing";
import type { PcbConstraint } from "@/lib/pcb";
import { genId } from "@/data/ids";
import {
  FIRMWARE_MODULES,
  type ArtifactCoverage,
  type HardwareRequirement,
  type ImplementationCoverage,
  type RequirementCategory,
  type RequirementCoverage,
  type RiskCoverage,
  type TestCoverage,
  type TraceTargetType,
  type TraceabilityLink,
} from "./traceabilityTypes";

/**
 * Traceability engine — resolves requirement links, suggests missing links and
 * computes coverage. Pure + deterministic; safe to run in tests without a store.
 */

export interface TraceabilityContext {
  project: Project;
  telemetryContract: TelemetryContract;
  testPlan: TestPlan;
  pcbConstraints: PcbConstraint[];
}

// ---------- applicability ----------

const RISK_APPLICABLE = new Set<RequirementCategory>([
  "power",
  "compute_connectivity",
  "sensing_temperature_humidity",
  "sensing_soil",
  "sensing_light",
  "enclosure_environment",
  "safety",
  "firmware_support",
]);

const ARTIFACT_APPLICABLE = new Set<RequirementCategory>([
  "power",
  "compute_connectivity",
  "sensing_temperature_humidity",
  "sensing_soil",
  "sensing_light",
  "user_interaction",
  "debug_test",
  "telemetry",
  "enclosure_environment",
  "mechanical",
  "manufacturing",
  "firmware_support",
  "pilot_readiness",
]);

const TELEMETRY_APPLICABLE = new Set<RequirementCategory>([
  "compute_connectivity",
  "sensing_temperature_humidity",
  "sensing_soil",
  "sensing_light",
  "telemetry",
  "firmware_support",
]);

const FIRMWARE_APPLICABLE = new Set<RequirementCategory>([
  "compute_connectivity",
  "sensing_temperature_humidity",
  "sensing_soil",
  "sensing_light",
  "user_interaction",
  "telemetry",
  "firmware_support",
]);

const COMPONENT_APPLICABLE = new Set<RequirementCategory>([
  "power",
  "compute_connectivity",
  "sensing_temperature_humidity",
  "sensing_soil",
  "sensing_light",
  "user_interaction",
  "debug_test",
]);

const PCB_APPLICABLE = new Set<RequirementCategory>([
  "power",
  "compute_connectivity",
  "sensing_temperature_humidity",
  "sensing_soil",
  "sensing_light",
  "debug_test",
  "enclosure_environment",
  "mechanical",
  "manufacturing",
]);

export const applicability = {
  needsRisk: (c: RequirementCategory) => RISK_APPLICABLE.has(c),
  needsArtifact: (c: RequirementCategory) => ARTIFACT_APPLICABLE.has(c),
  needsTelemetry: (c: RequirementCategory) => TELEMETRY_APPLICABLE.has(c),
  needsFirmware: (c: RequirementCategory) => FIRMWARE_APPLICABLE.has(c),
  needsComponent: (c: RequirementCategory) => COMPONENT_APPLICABLE.has(c),
  needsPcb: (c: RequirementCategory) => PCB_APPLICABLE.has(c),
};

// ---------- exclusion keyword matching ----------

/** Keywords that identify an excluded feature, keyed by requirement code. */
export const EXCLUSION_KEYWORDS: Record<string, string[]> = {
  "REQ-PWR-003": ["relay", "mains", "automation", "actuator"],
  "REQ-EXCL-001": ["camera"],
  "REQ-EXCL-002": ["ph sensor", "ec sensor", "nutrient"],
  "REQ-EXCL-003": ["co2", "co₂"],
  "REQ-EXCL-004": ["automation", "actuator", "valve", "fan", "grow light"],
  "REQ-EXCL-005": ["wireless pod", "smart pod", "gateway", "pod"],
  "REQ-EXCL-006": ["solar", "battery-first"],
};

function normalize(s: string): string {
  return s.toLowerCase();
}

/** Whether the excluded feature is confirmed absent from required hardware and listed as excluded. */
export function evaluateExclusion(req: HardwareRequirement, ctx: TraceabilityContext): boolean {
  const keywords = EXCLUSION_KEYWORDS[req.requirementCode] ?? [];
  if (keywords.length === 0) return true;
  const listedAsExcluded = ctx.project.hardExclusions.some((e) => keywords.some((k) => normalize(e).includes(k)));
  // Present as a required, active, non-note block?
  const presentAsHardware = ctx.project.blocks.some((b) => {
    if (b.category === "note" || b.status === "excluded" || b.status === "deferred") return false;
    const hay = `${normalize(b.name)} ${normalize(b.description ?? "")}`;
    return keywords.some((k) => hay.includes(k));
  });
  return listedAsExcluded && !presentAsHardware;
}

// ---------- link resolution ----------

export interface ResolvedTargets {
  block: string[];
  component: string[];
  net: string[];
  pin: string[];
  firmware_module: string[];
  telemetry_field: string[];
  pcb_constraint: string[];
  test_case: string[];
  qa_check: string[];
  risk: string[];
  fmea_item: string[];
  decision: string[];
  expert_feedback: string[];
  revision: string[];
  export_artifact: string[];
}

function emptyTargets(): ResolvedTargets {
  return {
    block: [],
    component: [],
    net: [],
    pin: [],
    firmware_module: [],
    telemetry_field: [],
    pcb_constraint: [],
    test_case: [],
    qa_check: [],
    risk: [],
    fmea_item: [],
    decision: [],
    expert_feedback: [],
    revision: [],
    export_artifact: [],
  };
}

/** Merge the requirement's explicit related-id arrays with accepted store links. */
export function resolveTargets(req: HardwareRequirement, acceptedLinks: TraceabilityLink[]): ResolvedTargets {
  const t = emptyTargets();
  const add = (type: TraceTargetType, ids: string[]) => {
    for (const id of ids) if (id && !t[type].includes(id)) t[type].push(id);
  };
  add("block", req.relatedBlockIds);
  add("component", req.relatedComponentIds);
  add("net", req.relatedNetIds);
  add("pin", req.relatedPinMapIds);
  add("firmware_module", req.relatedFirmwareModuleIds);
  add("telemetry_field", req.relatedTelemetryFieldIds);
  add("pcb_constraint", req.relatedPcbConstraintIds);
  add("test_case", req.relatedTestCaseIds);
  add("qa_check", req.relatedQaCheckIds);
  add("risk", req.relatedRiskIds);
  add("fmea_item", req.relatedFmeaItemIds);
  add("decision", req.relatedDecisionIds);
  add("expert_feedback", req.relatedExpertFeedbackIds);
  add("revision", req.relatedRevisionIds);
  for (const link of acceptedLinks) {
    if (link.requirementId === req.id) add(link.targetType, [link.targetId]);
  }
  return t;
}

// ---------- target descriptions ----------

export function describeTarget(type: TraceTargetType, id: string, ctx: TraceabilityContext): string {
  switch (type) {
    case "block":
      return ctx.project.blocks.find((b) => b.id === id)?.name ?? id;
    case "net":
      return ctx.project.nets.find((n) => n.id === id)?.name ?? id;
    case "pin": {
      const p = ctx.project.pinMap.find((x) => x.id === id);
      return p ? `${p.mcuPin} — ${p.function}` : id;
    }
    case "component": {
      const c = ctx.project.bom.find((x) => x.id === id);
      return c ? `${c.reference} — ${c.candidatePart}` : id;
    }
    case "firmware_module":
      return FIRMWARE_MODULES.find((m) => m.id === id)?.label ?? id;
    case "telemetry_field":
      return id;
    case "pcb_constraint":
      return ctx.pcbConstraints.find((x) => x.id === id)?.title ?? id;
    case "test_case":
      return ctx.testPlan.testCases.find((x) => x.id === id)?.title ?? id;
    case "risk":
      return ctx.project.risks.find((x) => x.id === id)?.title ?? id;
    case "decision":
      return ctx.project.decisions.find((x) => x.id === id)?.title ?? id;
    default:
      return id;
  }
}

function testCaseById(ctx: TraceabilityContext, id: string): TestCase | undefined {
  return ctx.testPlan.testCases.find((c) => c.id === id);
}

// ---------- coverage ----------

const IMPL_FRAC: Record<ImplementationCoverage, number> = { none: 0, partial: 0.5, good: 0.85, verified: 1 };
const TEST_FRAC: Record<TestCoverage, number> = { none: 0, partial: 0.5, good: 0.85, passed: 1 };
const RISK_FRAC: Record<RiskCoverage, number> = { none: 0, partial: 0.6, good: 1 };
const ART_FRAC: Record<ArtifactCoverage, number> = { none: 0, partial: 0.6, good: 1 };

export function computeRequirementCoverage(
  req: HardwareRequirement,
  ctx: TraceabilityContext,
  acceptedLinks: TraceabilityLink[],
): RequirementCoverage {
  const t = resolveTargets(req, acceptedLinks);
  const explanation: string[] = [];
  const isExclusion = req.category === "scope_exclusion";

  if (isExclusion) {
    const verified = evaluateExclusion(req, ctx);
    explanation.push(
      verified
        ? "Exclusion verified: the feature is absent from required hardware and listed in the project hard-exclusions."
        : "Exclusion NOT verified: the excluded feature appears in required hardware or is missing from the hard-exclusions list.",
    );
    return {
      requirementId: req.id,
      implementationCoverage: verified ? "verified" : "none",
      testCoverage: t.test_case.length ? "good" : "none",
      riskCoverage: t.risk.length ? "partial" : "none",
      artifactCoverage: "none",
      overallCoverageScore: verified ? 100 : 25,
      explanation,
      isExclusion: true,
      exclusionVerified: verified,
    };
  }

  const implCount = t.block.length + t.component.length + t.net.length + t.pin.length + t.firmware_module.length;
  let implementation: ImplementationCoverage;
  if (implCount === 0) implementation = "none";
  else if (t.block.length >= 1 && t.firmware_module.length >= 1 && (t.component.length >= 1 || t.net.length >= 1)) implementation = "verified";
  else if (implCount >= 3 || (t.block.length >= 1 && (t.component.length >= 1 || t.net.length >= 1))) implementation = "good";
  else implementation = "partial";
  explanation.push(
    implCount === 0
      ? "No implementation links (blocks, components, nets, pins or firmware)."
      : `Implemented by ${t.block.length} block(s), ${t.component.length} component(s), ${t.net.length} net(s), ${t.pin.length} pin(s), ${t.firmware_module.length} firmware module(s).`,
  );

  const testIds = t.test_case;
  const allPassed = testIds.length > 0 && testIds.every((id) => testCaseById(ctx, id)?.status === "passed");
  let test: TestCoverage;
  if (testIds.length === 0) test = "none";
  else if (allPassed) test = "passed";
  else if (testIds.length >= 2) test = "good";
  else test = "partial";
  explanation.push(
    testIds.length === 0
      ? "No verification test cases linked."
      : `Verified by ${testIds.length} test case(s)${allPassed ? " (all passed)" : ""}.`,
  );

  const riskCount = t.risk.length + t.fmea_item.length;
  const risk: RiskCoverage = riskCount === 0 ? "none" : riskCount >= 2 ? "good" : "partial";
  const artCount = t.pcb_constraint.length + t.telemetry_field.length;
  const artifact: ArtifactCoverage = artCount === 0 ? "none" : artCount >= 2 ? "good" : "partial";

  // Weighted score over applicable dimensions only.
  const dims: { frac: number; weight: number; applicable: boolean }[] = [
    { frac: IMPL_FRAC[implementation], weight: 40, applicable: true },
    { frac: TEST_FRAC[test], weight: 30, applicable: true },
    { frac: RISK_FRAC[risk], weight: 15, applicable: applicability.needsRisk(req.category) },
    { frac: ART_FRAC[artifact], weight: 15, applicable: applicability.needsArtifact(req.category) },
  ];
  const totalWeight = dims.filter((d) => d.applicable).reduce((a, d) => a + d.weight, 0) || 1;
  const overall = Math.round((dims.filter((d) => d.applicable).reduce((a, d) => a + d.frac * d.weight, 0) / totalWeight) * 100);

  return {
    requirementId: req.id,
    implementationCoverage: implementation,
    testCoverage: test,
    riskCoverage: risk,
    artifactCoverage: artifact,
    overallCoverageScore: overall,
    explanation,
    isExclusion: false,
    exclusionVerified: false,
  };
}

// ---------- link suggestions ----------

const TELEMETRY_KEYWORDS: Partial<Record<RequirementCategory, string[]>> = {
  sensing_temperature_humidity: ["temperature", "humidity"],
  sensing_soil: ["soil"],
  sensing_light: ["light"],
  compute_connectivity: ["signal", "connectivity"],
  telemetry: ["payload", "device", "recorded", "firmware", "status"],
};

/** Deterministically suggest links not already present on the requirement or accepted. */
export function suggestLinksForRequirement(
  req: HardwareRequirement,
  ctx: TraceabilityContext,
  acceptedLinks: TraceabilityLink[],
): TraceabilityLink[] {
  if (req.status === "deprecated") return [];
  const t = resolveTargets(req, acceptedLinks);
  const has = (type: TraceTargetType, id: string) => t[type].includes(id);
  const out: TraceabilityLink[] = [];
  const push = (targetType: TraceTargetType, targetId: string, relationship: TraceabilityLink["relationship"], notes: string) => {
    if (has(targetType, targetId)) return;
    if (out.some((l) => l.targetType === targetType && l.targetId === targetId)) return;
    out.push({ id: genId("tlink"), requirementId: req.id, targetType, targetId, relationship, confidence: "medium", notes });
  };

  const blockSet = new Set(t.block);

  // 1. Test cases that exercise a linked block.
  if (blockSet.size > 0) {
    for (const tc of ctx.testPlan.testCases) {
      if ((tc.relatedBlocks ?? []).some((b) => blockSet.has(b))) {
        push("test_case", tc.id, "verifies", `Test case exercises a linked block (${tc.relatedBlocks.filter((b) => blockSet.has(b)).join(", ")}).`);
      }
    }
  }

  // 2. Risks that affect a linked block.
  if (blockSet.size > 0) {
    for (const risk of ctx.project.risks) {
      if ((risk.affectedBlockIds ?? []).some((b) => blockSet.has(b))) {
        push("risk", risk.id, "affected_by", "Risk affects a linked block.");
      }
    }
  }

  // 3. PCB constraints that apply to a linked block.
  if (blockSet.size > 0) {
    for (const pc of ctx.pcbConstraints) {
      if ((pc.appliesToBlockIds ?? []).some((b) => blockSet.has(b))) {
        push("pcb_constraint", pc.id, "constrains", "PCB constraint applies to a linked block.");
      }
    }
  }

  // 4. Telemetry fields by category keyword.
  const keywords = TELEMETRY_KEYWORDS[req.category];
  if (keywords && applicability.needsTelemetry(req.category)) {
    const allFields = telemetryDeviceFields(ctx.telemetryContract);
    for (const f of allFields) {
      const hay = `${f.name} ${f.description ?? ""}`.toLowerCase();
      if (keywords.some((k) => hay.includes(k))) push("telemetry_field", f.name, "verifies", `Telemetry field matches ${req.category}.`);
    }
  }

  return out;
}

function telemetryDeviceFields(contract: TelemetryContract): TelemetryField[] {
  return [...contract.telemetryFields, ...contract.statusFields];
}

/** Suggest links across every requirement. */
export function suggestAllLinks(
  requirements: HardwareRequirement[],
  ctx: TraceabilityContext,
  acceptedLinks: TraceabilityLink[],
): TraceabilityLink[] {
  return requirements.flatMap((r) => suggestLinksForRequirement(r, ctx, acceptedLinks));
}

// ---------- coverage summary ----------

export interface CoverageSummaryResult {
  totalRequirements: number;
  averageScore: number;
  fullyCovered: number; // score >= 85
  partiallyCovered: number; // 40..84
  uncovered: number; // < 40
  mustTotal: number;
  mustCovered: number; // must with score >= 70
  mustUncovered: number;
  withoutTests: number;
  withoutImplementation: number;
  exclusionsVerified: number;
  exclusionsTotal: number;
}

export function computeCoverageSummary(
  requirements: HardwareRequirement[],
  ctx: TraceabilityContext,
  acceptedLinks: TraceabilityLink[],
): CoverageSummaryResult {
  const covs = requirements.map((r) => computeRequirementCoverage(r, ctx, acceptedLinks));
  const byId = new Map(requirements.map((r, i) => [r.id, covs[i]]));
  const scores = covs.map((c) => c.overallCoverageScore);
  const musts = requirements.filter((r) => r.priority === "must");
  const exclusions = requirements.filter((r) => r.category === "scope_exclusion");
  return {
    totalRequirements: requirements.length,
    averageScore: scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : 0,
    fullyCovered: covs.filter((c) => c.overallCoverageScore >= 85).length,
    partiallyCovered: covs.filter((c) => c.overallCoverageScore >= 40 && c.overallCoverageScore < 85).length,
    uncovered: covs.filter((c) => c.overallCoverageScore < 40).length,
    mustTotal: musts.length,
    mustCovered: musts.filter((r) => (byId.get(r.id)?.overallCoverageScore ?? 0) >= 70).length,
    mustUncovered: musts.filter((r) => (byId.get(r.id)?.overallCoverageScore ?? 0) < 70).length,
    withoutTests: covs.filter((c) => !c.isExclusion && c.testCoverage === "none").length,
    withoutImplementation: covs.filter((c) => !c.isExclusion && c.implementationCoverage === "none").length,
    exclusionsVerified: exclusions.filter((r) => byId.get(r.id)?.exclusionVerified).length,
    exclusionsTotal: exclusions.length,
  };
}
