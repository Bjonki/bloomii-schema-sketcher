import { genId } from "@/data/ids";
import {
  applicability,
  computeRequirementCoverage,
  evaluateExclusion,
  resolveTargets,
  type TraceabilityContext,
} from "./traceabilityEngine";
import type {
  GapSeverity,
  HardwareRequirement,
  TraceabilityGap,
  TraceabilityLink,
} from "./traceabilityTypes";

/**
 * Traceability gap analysis — proves, per requirement, whether it is implemented,
 * tested, risk-linked and constrained, and flags orphan hardware/tests.
 */

function sevForPriority(priority: HardwareRequirement["priority"], mustSev: GapSeverity, shouldSev: GapSeverity = "warning"): GapSeverity {
  if (priority === "must") return mustSev;
  if (priority === "should") return shouldSev;
  return "info";
}

function gap(
  req: HardwareRequirement,
  gapType: TraceabilityGap["gapType"],
  severity: GapSeverity,
  title: string,
  description: string,
  recommendation: string,
): TraceabilityGap {
  return { id: genId("gap"), requirementId: req.id, gapType, severity, title, description, recommendation };
}

/** Compute gaps for a single requirement. */
export function gapsForRequirement(
  req: HardwareRequirement,
  ctx: TraceabilityContext,
  acceptedLinks: TraceabilityLink[],
): TraceabilityGap[] {
  const out: TraceabilityGap[] = [];
  const cov = computeRequirementCoverage(req, ctx, acceptedLinks);
  const t = resolveTargets(req, acceptedLinks);
  const code = req.requirementCode;

  // Acceptance criteria.
  if (req.acceptanceCriteria.length === 0) {
    out.push(gap(req, "no_acceptance_criteria", "warning", `${code}: no acceptance criteria`, "The requirement has no acceptance criteria, so it cannot be objectively verified.", "Add explicit, testable acceptance criteria."));
  }

  // Scope exclusions get their own dedicated check.
  if (req.category === "scope_exclusion") {
    if (!evaluateExclusion(req, ctx)) {
      out.push(
        gap(
          req,
          "excluded_feature_present",
          "critical",
          `${code}: excluded feature present or not documented`,
          "An excluded feature appears in required hardware, or the exclusion is missing from the project hard-exclusions list.",
          "Remove/deferred the excluded block and add the feature to the project hard-exclusions.",
        ),
      );
    }
    return out;
  }

  // Implementation.
  if (cov.implementationCoverage === "none") {
    out.push(
      gap(
        req,
        "no_implementation",
        sevForPriority(req.priority, "critical", "warning"),
        `${code}: no implementation`,
        "No block, component, net, pin or firmware module implements this requirement.",
        "Link the architecture block(s) and supporting nets/components/firmware that implement it.",
      ),
    );
  }

  // Component mapping.
  if (applicability.needsComponent(req.category) && t.block.length > 0 && t.component.length === 0) {
    out.push(
      gap(
        req,
        "no_component_mapping",
        sevForPriority(req.priority, "error"),
        `${code}: no component mapping`,
        "The requirement has hardware blocks but no BOM component is linked.",
        "Map the block(s) to concrete BOM components in Component Mapping.",
      ),
    );
  }

  // Firmware support.
  if (applicability.needsFirmware(req.category) && t.firmware_module.length === 0) {
    out.push(
      gap(
        req,
        "no_firmware_support",
        sevForPriority(req.priority, "error"),
        `${code}: no firmware support`,
        "No firmware skeleton module is linked to support this requirement.",
        "Link the firmware module(s) that read the sensor / drive the output / build the telemetry.",
      ),
    );
  }

  // Telemetry field.
  if (applicability.needsTelemetry(req.category) && t.telemetry_field.length === 0) {
    out.push(
      gap(
        req,
        "no_telemetry_field",
        sevForPriority(req.priority, "error"),
        `${code}: no telemetry field`,
        "No telemetry field carries this requirement's data to the backend/app.",
        "Add or link the telemetry field(s) that report this capability.",
      ),
    );
  }

  // PCB constraint.
  if (applicability.needsPcb(req.category) && t.pcb_constraint.length === 0) {
    out.push(
      gap(
        req,
        "no_pcb_constraint",
        sevForPriority(req.priority, "warning", "info"),
        `${code}: no PCB constraint`,
        "No PCB layout constraint governs how this requirement is realised on the board.",
        "Link the antenna/sensor/analog/enclosure PCB constraint(s) that apply.",
      ),
    );
  }

  // Tests.
  if (cov.testCoverage === "none") {
    out.push(
      gap(
        req,
        "no_test",
        sevForPriority(req.priority, "error"),
        `${code}: no verification test`,
        "No test case verifies this requirement.",
        "Link (or add) a prototype/PCB/greenhouse test case that verifies it.",
      ),
    );
  }

  // Risk link.
  if (applicability.needsRisk(req.category) && t.risk.length === 0 && t.fmea_item.length === 0) {
    out.push(
      gap(
        req,
        "no_risk_link",
        sevForPriority(req.priority, "warning", "info"),
        `${code}: no risk link`,
        "No risk or FMEA item is associated with this requirement's failure modes.",
        "Link the relevant risk(s) so failure modes are tracked against this requirement.",
      ),
    );
  }

  // Conflicting status.
  if (req.status === "satisfied" && cov.overallCoverageScore < 50) {
    out.push(
      gap(
        req,
        "conflicting_status",
        "error",
        `${code}: status/coverage conflict`,
        `Marked "satisfied" but coverage is only ${cov.overallCoverageScore}/100.`,
        "Either add the missing implementation/tests or change the status.",
      ),
    );
  }
  if (req.status === "unsatisfied" && cov.overallCoverageScore >= 85) {
    out.push(
      gap(
        req,
        "conflicting_status",
        "info",
        `${code}: status/coverage conflict`,
        `Marked "unsatisfied" but coverage is ${cov.overallCoverageScore}/100.`,
        "Consider updating the status to reflect the strong coverage.",
      ),
    );
  }

  return out;
}

/** Orphan blocks + orphan tests: hardware/tests not traced to any requirement. */
export function orphanGaps(requirements: HardwareRequirement[], ctx: TraceabilityContext, acceptedLinks: TraceabilityLink[]): TraceabilityGap[] {
  const out: TraceabilityGap[] = [];
  const linkedBlocks = new Set<string>();
  const linkedTests = new Set<string>();
  for (const req of requirements) {
    const t = resolveTargets(req, acceptedLinks);
    t.block.forEach((b) => linkedBlocks.add(b));
    t.test_case.forEach((c) => linkedTests.add(c));
  }

  for (const b of ctx.project.blocks) {
    if (b.category === "note" || b.status === "excluded") continue;
    if (!linkedBlocks.has(b.id)) {
      out.push({
        id: genId("gap"),
        requirementId: "",
        gapType: "orphan_block",
        severity: "warning",
        title: `Orphan block: ${b.name}`,
        description: "This active block is not traced to any hardware requirement.",
        recommendation: "Link the block to a requirement, or add a requirement that justifies it.",
      });
    }
  }

  for (const c of ctx.testPlan.testCases) {
    if (!linkedTests.has(c.id)) {
      out.push({
        id: genId("gap"),
        requirementId: "",
        gapType: "orphan_test",
        severity: "info",
        title: `Orphan test: ${c.title}`,
        description: "This test case does not verify any requirement.",
        recommendation: "Link the test to the requirement(s) it verifies, or confirm it is exploratory.",
      });
    }
  }

  return out;
}

/** All traceability gaps: per-requirement + orphans, sorted by severity. */
export function computeAllGaps(requirements: HardwareRequirement[], ctx: TraceabilityContext, acceptedLinks: TraceabilityLink[]): TraceabilityGap[] {
  const order: Record<GapSeverity, number> = { critical: 0, error: 1, warning: 2, info: 3 };
  const gaps = [
    ...requirements.flatMap((r) => gapsForRequirement(r, ctx, acceptedLinks)),
    ...orphanGaps(requirements, ctx, acceptedLinks),
  ];
  return gaps.sort((a, b) => order[a.severity] - order[b.severity]);
}

export interface GapSummary {
  total: number;
  critical: number;
  error: number;
  warning: number;
  info: number;
}

export function summarizeGaps(gaps: TraceabilityGap[]): GapSummary {
  return {
    total: gaps.length,
    critical: gaps.filter((g) => g.severity === "critical").length,
    error: gaps.filter((g) => g.severity === "error").length,
    warning: gaps.filter((g) => g.severity === "warning").length,
    info: gaps.filter((g) => g.severity === "info").length,
  };
}
