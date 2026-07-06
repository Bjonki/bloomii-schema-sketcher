import { nowIso } from "@/data/ids";
import type { CockpitInput } from "@/lib/cockpit";
import { buildGraphIndex, buildHardwareKnowledgeGraph, incoming, otherEnd, outgoing } from "@/lib/graph";
import type { GraphIndex, GraphNode, HardwareGraph, NodeType } from "@/lib/graph";
import { buildDefaultBloomiiRules, buildRuleContext, evaluateRules } from "@/lib/rules";
import type { RuleResult, RuleStage, RuleSuppression } from "@/lib/rules";
import { detectStaleArtifacts } from "./stalenessEngine";
import {
  ARTIFACT_SECTION,
  type AffectedArtifact,
  type ImpactResult,
  type ImpactScenario,
  type ImpactSeverity,
  type ImpactType,
  type Recommendation,
  type RecommendedRevisionChange,
  type RequiredAction,
  type RuleViolationRef,
  type ScenarioType,
  type StaleArtifact,
} from "./impactTypes";

export interface ImpactContext {
  input: CockpitInput;
  graph: HardwareGraph;
  index: GraphIndex;
  ruleResults: RuleResult[];
}

export function buildImpactContext(input: CockpitInput, targetStage: RuleStage, suppressions: RuleSuppression[] = []): ImpactContext {
  const graph = buildHardwareKnowledgeGraph(input);
  const index = buildGraphIndex(graph);
  const ruleCtx = buildRuleContext(input, targetStage, suppressions);
  const { results } = evaluateRules(buildDefaultBloomiiRules(), ruleCtx);
  return { input, graph, index, ruleResults: results };
}

// ---------- traversal ----------

const SEV_RANK: Record<ImpactSeverity, number> = { low: 0, medium: 1, high: 2, critical: 3 };
const maxSev = (a: ImpactSeverity, b: ImpactSeverity): ImpactSeverity => (SEV_RANK[a] >= SEV_RANK[b] ? a : b);

/** BFS to depth 3, recording the minimum depth each node is reached at. */
function neighborhoodDepths(index: GraphIndex, sourceIds: string[]): Map<string, number> {
  const depth = new Map<string, number>();
  for (const id of sourceIds) depth.set(id, 0);
  let frontier = sourceIds.filter((id) => index.nodesById.has(id));
  for (let d = 1; d <= 3; d++) {
    const next: string[] = [];
    for (const id of frontier) {
      for (const e of [...outgoing(index, id), ...incoming(index, id)]) {
        const other = otherEnd(e, id);
        if (!depth.has(other)) { depth.set(other, d); next.push(other); }
      }
    }
    frontier = next;
  }
  return depth;
}

const depthSeverity = (d: number): ImpactSeverity => (d <= 1 ? "high" : d === 2 ? "medium" : "low");

function impactTypeFor(nt: NodeType, st: ScenarioType): ImpactType {
  if (nt === "qa_check") return "affects_pilot_readiness";
  switch (st) {
    case "remove_artifact":
    case "defer_artifact":
      if (nt === "component") return "must_remove";
      if (nt === "test_case") return "must_retest";
      if (nt === "fmea_item") return "should_review";
      return "should_review";
    case "add_artifact":
      if (nt === "compliance_item") return "must_add";
      if (nt === "decision") return "creates_scope_risk";
      return "should_review";
    case "change_pin":
    case "change_net":
      if (nt === "firmware_module") return "must_update";
      if (nt === "test_case") return "must_retest";
      if (nt === "pcb_constraint") return "must_revalidate";
      return "should_review";
    case "replace_component":
      if (nt === "pcb_constraint") return "must_revalidate";
      if (nt === "test_case") return "must_retest";
      if (nt === "component") return "must_update";
      return "must_update";
    case "change_power_model":
      if (nt === "test_case") return "must_retest";
      if (nt === "electrical_assumption" || nt === "power_rail" || nt === "pcb_constraint") return "must_update";
      return "should_review";
    case "change_sensor_scope":
      if (nt === "test_case") return "must_retest";
      if (nt === "telemetry_field" || nt === "firmware_module" || nt === "sensor_quality_rule") return "must_update";
      return "should_review";
    case "change_enclosure_constraint":
      if (nt === "test_case") return "must_retest";
      if (nt === "mechanical_constraint" || nt === "pcb_constraint") return "must_update";
      if (nt === "block" || nt === "connector") return "must_revalidate";
      return "should_review";
    case "change_firmware_payload":
      if (nt === "test_case") return "must_retest";
      if (nt === "telemetry_field" || nt === "firmware_module" || nt === "sensor_quality_rule") return "must_update";
      return "should_review";
    case "expert_feedback_action":
      if (nt === "test_case") return "must_retest";
      return "must_update";
    case "change_revision":
      return "should_review";
    case "modify_artifact":
    default:
      if (nt === "test_case") return "must_retest";
      return "should_review";
  }
}

function reasonFor(node: GraphNode, impact: ImpactType, depth: number): string {
  const rel = depth <= 1 ? "directly related" : depth === 2 ? "indirectly related (2 hops)" : "contextually related (3 hops)";
  switch (impact) {
    case "must_update": return `${node.label} is ${rel} and must be updated to stay consistent.`;
    case "must_remove": return `${node.label} depends on the removed artifact and should be removed/deferred.`;
    case "must_retest": return `${node.label} covers the changed artifact and must be rerun.`;
    case "must_revalidate": return `${node.label} must be revalidated after this change.`;
    case "affects_pilot_readiness": return `${node.label} is a pilot QA/readiness item affected by this change.`;
    case "creates_scope_risk": return `${node.label} indicates a scope decision this change may violate.`;
    case "must_add": return `${node.label} likely needs to be added to support this change.`;
    case "creates_rule_violation": return `${node.label} is involved in a design-rule violation created by this change.`;
    default: return `${node.label} is ${rel} and should be reviewed.`;
  }
}

const actionFor: Record<ImpactType, string> = {
  must_update: "Update this artifact.",
  should_review: "Review for consistency.",
  may_be_stale: "Regenerate if it was exported.",
  must_remove: "Remove or defer this artifact.",
  must_add: "Add this supporting artifact.",
  must_retest: "Re-run this test.",
  must_revalidate: "Re-validate this artifact.",
  creates_rule_violation: "Resolve the design-rule violation.",
  creates_scope_risk: "Reconcile with the scope decision.",
  affects_pilot_readiness: "Update the pilot QA / readiness item.",
};

// ---------- main ----------

const CHANGE_TYPE_BY_SCENARIO: Record<ScenarioType, string> = {
  remove_artifact: "removed",
  add_artifact: "added",
  modify_artifact: "modified",
  defer_artifact: "deferred",
  replace_component: "component_changed",
  change_pin: "pin_changed",
  change_net: "net_changed",
  change_power_model: "modified",
  change_sensor_scope: "modified",
  change_enclosure_constraint: "constraint_changed",
  change_firmware_payload: "telemetry_changed",
  change_revision: "modified",
  expert_feedback_action: "expert_feedback_response",
};

const REASON_BY_SCENARIO: Record<ScenarioType, string> = {
  remove_artifact: "scope_control",
  add_artifact: "scope_control",
  modify_artifact: "founder_decision",
  defer_artifact: "scope_control",
  replace_component: "component_availability",
  change_pin: "firmware_constraint",
  change_net: "founder_decision",
  change_power_model: "founder_decision",
  change_sensor_scope: "scope_control",
  change_enclosure_constraint: "enclosure_constraint",
  change_firmware_payload: "firmware_constraint",
  change_revision: "founder_decision",
  expert_feedback_action: "expert_feedback",
};

const FORBIDDEN_ADD = /battery|charger|solar|pod|relay|mains|camera|automation|valve|fan/i;
const ESSENTIAL_REMOVE = /debug|program|uart|usb|esp32|regulator|soil probe/i;

export function analyzeImpact(scenario: ImpactScenario, ctx: ImpactContext): ImpactResult {
  const { index, input } = ctx;
  const depths = neighborhoodDepths(index, scenario.sourceNodeIds);
  const failingRules = ctx.ruleResults.filter((r) => r.status === "fail");
  const ruleNodeSet = new Set(failingRules.flatMap((r) => r.affectedNodeIds));

  const affected: AffectedArtifact[] = [];
  let overall: ImpactSeverity = "low";

  for (const [nodeId, depth] of depths) {
    if (depth === 0) continue; // skip the source nodes themselves
    const node = index.nodesById.get(nodeId);
    if (!node) continue;
    let impactType = impactTypeFor(node.nodeType, scenario.scenarioType);
    let severity = depthSeverity(depth);

    // Upgrades.
    if (node.nodeType === "fmea_item" && node.severity === "critical") severity = "critical";
    if (node.nodeType === "qa_check") severity = maxSev(severity, "medium");
    if (ruleNodeSet.has(nodeId)) { impactType = "creates_rule_violation"; severity = maxSev(severity, "high"); }
    if (impactType === "must_retest" && node.severity === "critical") severity = maxSev(severity, "high");

    affected.push({ nodeId, artifactType: node.nodeType, title: node.label, impactType, severity, reason: reasonFor(node, impactType, depth), suggestedAction: actionFor[impactType] });
    overall = maxSev(overall, severity);
  }

  affected.sort((a, b) => SEV_RANK[b.severity] - SEV_RANK[a.severity] || a.title.localeCompare(b.title));

  const byType = (t: NodeType | NodeType[]) => affected.filter((a) => (Array.isArray(t) ? t.includes(a.artifactType) : a.artifactType === t));

  // Rule violations relevant to this change (source or impacted nodes involved).
  const touched = new Set<string>([...scenario.sourceNodeIds, ...affected.map((a) => a.nodeId)]);
  const ruleViolations: RuleViolationRef[] = failingRules
    .filter((r) => r.affectedNodeIds.length === 0 || r.affectedNodeIds.some((id) => touched.has(id)))
    .slice(0, 12)
    .map((r) => ({ ruleCode: r.ruleCode, title: r.title, severity: r.severity, message: r.message }));

  // Scope risk detection.
  const scopeRisk = scenario.scenarioType === "add_artifact" && FORBIDDEN_ADD.test(scenario.proposedChangeSummary + scenario.title)
    || scenario.scenarioType === "change_sensor_scope" && /pod|battery/i.test(scenario.proposedChangeSummary)
    || ruleViolations.some((v) => /SCOPE/i.test(v.ruleCode) && (v.severity === "critical" || v.severity === "error"));
  const essentialRemoval = (scenario.scenarioType === "remove_artifact" || scenario.scenarioType === "defer_artifact") && ESSENTIAL_REMOVE.test(scenario.proposedChangeSummary + scenario.title + scenario.sourceNodeIds.join(" "));

  if (ruleViolations.some((v) => v.severity === "critical")) overall = "critical";
  else if (ruleViolations.length) overall = maxSev(overall, "high");
  if (scopeRisk || essentialRemoval) overall = maxSev(overall, "high");

  // Stale artifacts (existing + scenario-driven).
  const stale = mergeStale(detectStaleArtifacts(input), staleForScenario(scenario, input));
  const affectedExports = stale;

  const requiredActions = buildRequiredActions(affected, stale);
  const recommendation = recommend(scenario.scenarioType, overall, ruleViolations, scopeRisk, essentialRemoval);
  const recommendedRevisionChange = buildRevisionChange(scenario, affected);
  const rationale = buildRationale(overall, recommendation, ruleViolations, scopeRisk, essentialRemoval);

  return {
    id: `impact_${scenario.id}`,
    scenarioId: scenario.id,
    severity: overall,
    summary: `${affected.length} artifact(s) affected across ${new Set(affected.map((a) => a.artifactType)).size} type(s); ${ruleViolations.length} rule violation(s); ${stale.length} stale artifact(s).`,
    affectedArtifacts: affected,
    affectedRequirements: byType("requirement"),
    affectedComponents: byType("component"),
    affectedNets: byType("net"),
    affectedPins: byType(["pin", "port"]),
    affectedFirmwareModules: byType("firmware_module"),
    affectedTelemetryFields: byType("telemetry_field"),
    affectedPcbConstraints: byType("pcb_constraint"),
    affectedMechanicalConstraints: byType("mechanical_constraint"),
    affectedTests: byType("test_case"),
    affectedQaChecks: byType("qa_check"),
    affectedFmeaItems: byType("fmea_item"),
    affectedExpertFeedback: byType("expert_feedback"),
    affectedRevisions: byType(["revision", "change"]),
    affectedExports,
    staleArtifacts: stale,
    requiredActions,
    ruleViolations,
    recommendedRevisionChange,
    recommendation,
    rationale,
  };
}

function recommend(st: ScenarioType, severity: ImpactSeverity, violations: RuleViolationRef[], scopeRisk: boolean, essentialRemoval: boolean): Recommendation {
  if (scopeRisk || essentialRemoval) return "do_not_proceed";
  if (violations.some((v) => v.severity === "critical")) return "do_not_proceed";
  const base: Record<ScenarioType, Recommendation> = {
    remove_artifact: "proceed_with_updates",
    add_artifact: "do_not_proceed",
    modify_artifact: "proceed_with_updates",
    defer_artifact: "proceed_with_updates",
    replace_component: "needs_expert_review",
    change_pin: "proceed_with_updates",
    change_net: "proceed_with_updates",
    change_power_model: "needs_expert_review",
    change_sensor_scope: "proceed_with_updates",
    change_enclosure_constraint: "needs_expert_review",
    change_firmware_payload: "proceed_with_updates",
    change_revision: "proceed_with_updates",
    expert_feedback_action: "proceed_with_updates",
  };
  void severity;
  return base[st];
}

function buildRequiredActions(affected: AffectedArtifact[], stale: StaleArtifact[]): RequiredAction[] {
  const out: RequiredAction[] = [];
  const push = (title: string, detail: string, section: string, severity: ImpactSeverity) => {
    if (out.some((a) => a.title === title)) return;
    out.push({ id: `ra_${out.length}`, title, detail, section, severity });
  };
  if (affected.some((a) => a.artifactType === "pin" || a.artifactType === "port")) push("Update the firmware pin map", "Reconcile the pin map with the change.", "pinMap", "high");
  if (affected.some((a) => a.artifactType === "firmware_module")) push("Update the firmware skeleton", "Regenerate/adjust the firmware modules.", "firmware", "high");
  if (affected.some((a) => a.artifactType === "telemetry_field")) push("Update the telemetry contract", "Bump the payload version and adjust fields.", "telemetryContract", "high");
  if (affected.some((a) => a.artifactType === "component")) push("Update component mapping + regenerate SKiDL", "Re-select parts and regenerate the EDA draft.", "componentMapping", "medium");
  if (affected.some((a) => a.artifactType === "pcb_constraint")) push("Revalidate PCB constraints", "Re-check the affected PCB constraints.", "pcbConstraints", "medium");
  if (affected.some((a) => a.artifactType === "mechanical_constraint")) push("Update mechanical constraints", "Re-check enclosure/mechanical constraints.", "mechanical", "medium");
  if (affected.some((a) => a.artifactType === "test_case")) push("Re-run affected tests", "Add/rerun the affected test cases.", "testPlan", "medium");
  if (affected.some((a) => a.artifactType === "qa_check")) push("Update pilot QA", "Reconcile pilot QA with the change.", "pilotPack", "medium");
  if (affected.some((a) => a.artifactType === "fmea_item")) push("Review FMEA items", "Update FMEA for the change.", "fmea", "medium");
  push("Re-run the design rules", "Re-evaluate the design rules after the change.", "rules", "medium");
  push("Update the release notes + create a revision change", "Record the change and its verification.", "revisions", "medium");
  if (stale.length) push("Mark stale exports for regeneration", `${stale.length} export(s) may be stale.`, "export", "medium");
  return out;
}

function buildRevisionChange(scenario: ImpactScenario, affected: AffectedArtifact[]): RecommendedRevisionChange {
  return {
    title: scenario.title,
    description: scenario.proposedChangeSummary || scenario.description,
    changeType: CHANGE_TYPE_BY_SCENARIO[scenario.scenarioType],
    reason: REASON_BY_SCENARIO[scenario.scenarioType],
    affectedIds: [...scenario.sourceNodeIds, ...affected.slice(0, 20).map((a) => a.nodeId)],
    requirementsAffected: affected.filter((a) => a.artifactType === "requirement").map((a) => a.nodeId),
    testsAffected: affected.filter((a) => a.artifactType === "test_case").map((a) => a.nodeId),
    verificationMethod: affected.some((a) => a.artifactType === "test_case") ? "Re-run the affected tests and design rules." : "Re-run the design rules and expert review as needed.",
  };
}

function buildRationale(severity: ImpactSeverity, rec: Recommendation, violations: RuleViolationRef[], scopeRisk: boolean, essentialRemoval: boolean): string {
  const parts: string[] = [];
  parts.push(`Overall impact severity is ${severity}.`);
  if (scopeRisk) parts.push("This change conflicts with an MVP scope decision.");
  if (essentialRemoval) parts.push("This removes/defers an artifact essential to prototype/pilot.");
  if (violations.length) parts.push(`${violations.length} design-rule violation(s) are involved.`);
  parts.push(`Recommendation: ${rec.replace(/_/g, " ")}.`);
  return parts.join(" ");
}

// ---------- stale helpers ----------

function mergeStale(a: StaleArtifact[], b: StaleArtifact[]): StaleArtifact[] {
  const map = new Map<string, StaleArtifact>();
  for (const s of [...a, ...b]) map.set(s.artifactId, s);
  return [...map.values()];
}

/** Which generated artifacts this scenario would render stale (advisory). */
function staleForScenario(scenario: ImpactScenario, input: CockpitInput): StaleArtifact[] {
  const rev = input.revisions.find((r) => r.id === input.currentRevisionId);
  const currentRevisionId = rev?.revisionCode ?? input.project.revision;
  const map: Partial<Record<ScenarioType, { id: string; title: string; sev: ImpactSeverity }[]>> = {
    replace_component: [{ id: "component_mapping_report.md", title: "Component mapping report", sev: "high" }, { id: "skidl_draft.py", title: "SKiDL draft", sev: "high" }, { id: "hardware_review_pack.md", title: "Hardware review pack", sev: "medium" }],
    change_pin: [{ id: "firmware_skeleton", title: "Firmware skeleton", sev: "high" }, { id: "skidl_draft.py", title: "SKiDL draft", sev: "medium" }],
    change_firmware_payload: [{ id: "telemetry_contract.md", title: "Telemetry contract", sev: "high" }, { id: "firmware_skeleton", title: "Firmware skeleton", sev: "medium" }],
    change_enclosure_constraint: [{ id: "pcb_layout_constraints.md", title: "PCB layout constraints", sev: "medium" }, { id: "mechanical_requirements.md", title: "Mechanical requirements", sev: "medium" }],
    change_power_model: [{ id: "electrical_budget_report.md", title: "Electrical budget report", sev: "high" }],
    expert_feedback_action: [{ id: "current_revision_release_notes.md", title: "Current revision release notes", sev: "medium" }, { id: "expert_feedback_response_log.md", title: "Expert feedback response log", sev: "medium" }],
    remove_artifact: [{ id: "hardware_review_pack.md", title: "Hardware review pack", sev: "medium" }],
  };
  const entries = map[scenario.scenarioType] ?? [];
  return entries.map((e) => ({ id: `stale_scn_${e.id}`, artifactType: "export", artifactId: e.id, title: e.title, generatedFromRevisionId: "", currentRevisionId, staleReason: "This proposed change would make the artifact stale.", recommendedAction: "regenerate", severity: e.sev }));
}

/** Convenience factory for an ad-hoc scenario. */
export function newScenario(patch: Partial<ImpactScenario> & { scenarioType: ScenarioType; sourceNodeIds: string[] }): ImpactScenario {
  return {
    id: patch.id ?? `scn_${Math.random().toString(36).slice(2, 8)}`,
    title: patch.title ?? "Proposed change",
    description: patch.description ?? "",
    scenarioType: patch.scenarioType,
    sourceNodeIds: patch.sourceNodeIds,
    proposedChangeSummary: patch.proposedChangeSummary ?? "",
    targetStage: patch.targetStage ?? "expert_review",
    createdAt: nowIso(),
  };
}

export { ARTIFACT_SECTION };
