import { analyzeImpact, newScenario, RECOMMENDATION_LABEL, type ImpactResult, type ImpactScenario } from "@/lib/impact";
import type { EngineeringReadinessStatus } from "@/lib/cockpit";
import { blockersForStage, type BlockingStage } from "@/lib/rules";
import {
  criticalRuleFails,
  failingRules,
  feedback,
  g,
  groundFmea,
  groundReadiness,
  groundRevision,
  groundRule,
  nodesByKeyword,
  topFmeaRisks,
  traceSummary,
} from "./copilotGrounding";
import type { Confidence, CopilotContext, CopilotIntent, CopilotQuestion, Grounding } from "./copilotTypes";
import { OUT_OF_SCOPE_MESSAGE } from "./copilotTypes";

export interface AnswerDraft {
  answer: string;
  confidence: Confidence;
  grounding: Grounding[];
  relatedNodeIds: string[];
  ruleResultIds: string[];
  impactScenarioIds: string[];
  warnings: string[];
  nextActions: string[];
}

function statusPhrase(s: EngineeringReadinessStatus): string {
  switch (s) {
    case "review_ready": return "ready";
    case "developing": return "almost ready";
    case "blocked": return "blocked";
    default: return "not ready";
  }
}

function block(title: string, lines: string[]): string {
  return lines.length ? `**${title}**\n${lines.map((l) => `- ${l}`).join("\n")}` : "";
}

function compose(parts: string[]): string {
  return parts.filter(Boolean).join("\n\n");
}

// ---------- readiness ----------

type ReadinessKind = "expert_review" | "pcb_prep" | "prototype" | "pilot" | "overall";

function readinessDraft(ctx: CopilotContext, kind: ReadinessKind): AnswerDraft {
  const cat = kind === "pcb_prep" ? ctx.cockpit.overallPcbPrep
    : kind === "prototype" ? ctx.cockpit.overallPrototype
      : kind === "pilot" ? ctx.cockpit.overallPilotPrep
        : ctx.cockpit.overallExpertReview;
  const label = kind === "pcb_prep" ? "PCB-prep" : kind === "prototype" ? "prototype-prep" : kind === "pilot" ? "pilot-prep" : "expert-review";
  const phrase = statusPhrase(cat.status);
  const fails = failingRules(ctx);
  const crit = criticalRuleFails(ctx);

  const direct = `**${label} readiness: ${phrase.toUpperCase()}** (${cat.score}%). This is an engineering-readiness estimate — not a claim of manufacturing readiness.`;
  const why = `**Why**\n${cat.explanation}`;
  const evidence = block("Evidence from the project", [
    `Execution cockpit ${label} score: ${cat.score}% (${cat.status}).`,
    `${fails.length} failing design rule(s), ${crit.length} of them error/critical.`,
    ctx.currentRevision ? `Current revision ${ctx.currentRevision.revisionCode} (${ctx.currentRevision.status}).` : "No current revision.",
  ]);
  const blockers = block("Risks / blockers", cat.blockers.length ? cat.blockers.slice(0, 6) : ["No blocking gaps captured for this stage."]);
  const actions = cat.nextActions.length ? cat.nextActions.slice(0, 5) : ctx.cockpit.nextActions.slice(0, 4).map((a) => a.title);
  const next = block("Recommended next actions", actions);
  const related = block("Related artifacts", ["Execution Cockpit", "Design Rules", "Traceability", "FMEA"]);

  const grounding: Grounding[] = [groundReadiness(ctx), ...crit.slice(0, 4).map(groundRule)];
  const rev = groundRevision(ctx);
  if (rev) grounding.push(rev);

  return {
    answer: compose([direct, why, evidence, blockers, next, related]),
    confidence: cat.status === "not_started" ? "low" : "high",
    grounding,
    relatedNodeIds: [],
    ruleResultIds: crit.map((r) => r.ruleCode),
    impactScenarioIds: [],
    warnings: cat.status === "blocked" ? ["This stage is blocked — resolve the critical items before proceeding."] : [],
    nextActions: actions,
  };
}

// ---------- what blocks ----------

function blocksDraft(ctx: CopilotContext): AnswerDraft {
  const stages: BlockingStage[] = ["expert_review", "pcb_prep", "pcb_manufacture", "bringup", "greenhouse_test", "pilot"];
  const lines: string[] = [];
  const rules: string[] = [];
  for (const s of stages) {
    const items = blockersForStage(ctx.ruleResults, s);
    if (items.length) { lines.push(`${s.replace(/_/g, " ")}: ${items.length} blocker(s) — ${items.slice(0, 3).map((r) => r.ruleCode).join(", ")}`); items.forEach((r) => rules.push(r.ruleCode)); }
  }
  const cockpitBlockers = ctx.cockpit.blockers.slice(0, 6).map((b) => b.message);
  const direct = lines.length ? `**Rev 0.1 has blocking gaps at ${lines.length} stage(s).**` : "**No hard rule blockers at the moment** — but review the warnings below.";
  return {
    answer: compose([
      direct,
      block("Blockers by stage (design rules)", lines.length ? lines : ["No stage-blocking rule failures."]),
      block("Cross-module blockers (cockpit)", cockpitBlockers.length ? cockpitBlockers : ["None."]),
      block("Recommended next actions", ctx.cockpit.nextActions.slice(0, 5).map((a) => a.title)),
      block("Related artifacts", ["Design Rules", "Execution Cockpit"]),
    ]),
    confidence: "high",
    grounding: [groundReadiness(ctx), ...criticalRuleFails(ctx).slice(0, 5).map(groundRule)],
    relatedNodeIds: [],
    ruleResultIds: [...new Set(rules)],
    impactScenarioIds: [],
    warnings: [],
    nextActions: ctx.cockpit.nextActions.slice(0, 5).map((a) => a.title),
  };
}

// ---------- rule failure ----------

function ruleFailureDraft(ctx: CopilotContext, q: CopilotQuestion): AnswerDraft {
  const fails = failingRules(ctx);
  const t = q.text.toLowerCase();
  const match = fails.find((r) => t.includes(r.ruleCode.toLowerCase()) || r.title.toLowerCase().split(" ").some((w) => w.length > 4 && t.includes(w))) ?? criticalRuleFails(ctx)[0] ?? fails[0];
  if (!match) return simpleDraft("No design rules are currently failing for this stage — nothing to explain.", "high", [groundReadiness(ctx)]);
  const suppressNote = match.severity === "critical" ? "Suppression is discouraged for a critical scope/safety rule — resolve it instead." : "This can be suppressed with a documented rationale and expiry if you accept the risk.";
  return {
    answer: compose([
      `**${match.ruleCode} — ${match.title}: FAIL (${match.severity}).**`,
      `**Why**\n${match.message} ${match.explanation}`,
      block("Affected artifacts", match.affectedNodeIds.length ? match.affectedNodeIds.slice(0, 8) : ["Project-level (no specific nodes)."]),
      block("Blocking stage", [match.blockingStage === "none" ? "Non-blocking (advisory)." : match.blockingStage.replace(/_/g, " ")]),
      block("Suggested fix", match.suggestedFixes),
      block("Suppression", [suppressNote]),
    ]),
    confidence: "high",
    grounding: [groundRule(match), groundReadiness(ctx)],
    relatedNodeIds: match.affectedNodeIds,
    ruleResultIds: [match.ruleCode],
    impactScenarioIds: [],
    warnings: match.severity === "critical" ? ["This is a critical rule — do not suppress without strong rationale."] : [],
    nextActions: match.suggestedFixes,
  };
}

// ---------- fmea ----------

function fmeaDraft(ctx: CopilotContext, q: CopilotQuestion): AnswerDraft {
  const t = q.text.toLowerCase();
  const specific = ctx.input.fmeaItems.find((f) => t.includes(f.fmeaCode.toLowerCase()));
  if (specific) {
    return {
      answer: compose([
        `**${specific.fmeaCode} — ${specific.failureMode}** (${specific.criticality}, RPN ${specific.rpn}).`,
        `**Why / effect**\n${specific.effect}`,
        block("Scoring", [`Severity ${specific.severity}, Occurrence ${specific.occurrence}, Detection ${specific.detection} → RPN ${specific.rpn}.`]),
        block("Mitigation", [`Status: ${specific.mitigationStatus}.`, ...(specific.recommendedMitigations ?? [])]),
        block("Linked tests", specific.linkedTestCaseIds.length ? specific.linkedTestCaseIds : ["No test coverage — add one."]),
        block("Due stage", [specific.dueStage.replace(/_/g, " ")]),
        block("Next action", [specific.linkedTestCaseIds.length ? "Verify the mitigation and link it to a revision change." : "Add a test and a mitigation before the due stage."]),
      ]),
      confidence: "high",
      grounding: [groundFmea(specific)],
      relatedNodeIds: [`fmea_item:${specific.id}`],
      ruleResultIds: [],
      impactScenarioIds: [],
      warnings: specific.criticality === "critical" && specific.mitigationStatus !== "verified" ? ["Unmitigated critical failure mode."] : [],
      nextActions: ["Add/verify a mitigation and link a test."],
    };
  }
  const top = topFmeaRisks(ctx, 5);
  return {
    answer: compose([
      `**Top ${top.length} hardware risk(s) by RPN:**`,
      block("Risks", top.map((f) => `${f.fmeaCode}: ${f.failureMode} — ${f.criticality}, RPN ${f.rpn}, mitigation ${f.mitigationStatus}`)),
      block("Risks / blockers", top.filter((f) => f.mitigationStatus !== "verified").map((f) => `${f.fmeaCode} is not yet verified.`)),
      block("Recommended next actions", ["Mitigate the critical items and link each to a test.", "Ensure the top risks appear in the test plan."]),
      block("Related artifacts", ["FMEA", "Test Plan"]),
    ]),
    confidence: "high",
    grounding: top.map(groundFmea),
    relatedNodeIds: top.map((f) => `fmea_item:${f.id}`),
    ruleResultIds: [],
    impactScenarioIds: [],
    warnings: [],
    nextActions: ["Mitigate critical FMEA items and link tests."],
  };
}

// ---------- traceability ----------

function traceDraft(ctx: CopilotContext, q: CopilotQuestion): AnswerDraft {
  const s = traceSummary(ctx);
  const t = q.text.toLowerCase();
  const soil = /soil/.test(t);
  const tests = soil ? nodesByKeyword(ctx, ["soil", "dry", "wet"], ["test_case"]).map((n) => n.label) : [];
  const direct = soil
    ? (tests.length ? `**Soil-moisture is covered by ${tests.length} test(s).**` : "**No soil-specific test found** — add a dry/wet calibration test.")
    : `**${s.mustUncovered} must requirement(s) lack full coverage; ${s.withoutTests} requirement(s) have no test.**`;
  return {
    answer: compose([
      direct,
      soil && tests.length ? block("Tests", tests) : "",
      block("Coverage", [`${s.mustCovered}/${s.mustTotal} must requirements covered.`, `${s.withoutTests} without tests, ${s.withoutImplementation} without implementation.`]),
      block("Gaps", s.mustUncovered ? [`${s.mustUncovered} must requirement(s) not yet covered.`] : ["No must-requirement coverage gaps."]),
      block("Next action", ["Link uncovered must requirements to implementation and a verifying test."]),
      block("Related artifacts", ["Traceability", "Test Plan"]),
    ]),
    confidence: "high",
    grounding: [g("traceability_gap", "coverage", "Traceability coverage", `${s.mustCovered}/${s.mustTotal} must covered; ${s.withoutTests} without tests.`), groundReadiness(ctx)],
    relatedNodeIds: [],
    ruleResultIds: ["RULE-TRACE-002"],
    impactScenarioIds: [],
    warnings: s.mustUncovered ? ["Uncovered must requirements are an expert-review blocker."] : [],
    nextActions: ["Close must-requirement coverage gaps."],
  };
}

// ---------- impact ----------

const SCENARIO_KEYWORDS: [RegExp, string][] = [
  [/light/, "remove_light_sensor"],
  [/esp32|module/, "change_esp32"],
  [/adc|soil pin|soil adc/, "change_soil_adc_pin"],
  [/battery|charger/, "add_battery_charger"],
  [/connector/, "change_soil_connector"],
  [/debug|program header/, "remove_debug_header"],
  [/telemetry|payload/, "change_telemetry_field"],
  [/enclosure|mounting/, "change_enclosure_mounting"],
  [/pod/, "add_wireless_pods"],
  [/regulator/, "change_regulator"],
];

function pickScenario(ctx: CopilotContext, q: CopilotQuestion): ImpactScenario {
  const t = q.text.toLowerCase();
  for (const [re, key] of SCENARIO_KEYWORDS) {
    if (re.test(t)) { const s = ctx.predefinedScenarios.find((x) => x.id === key); if (s) return s; }
  }
  return newScenario({ scenarioType: "modify_artifact", sourceNodeIds: q.selectedNodeIds, title: "Proposed change", description: q.text, proposedChangeSummary: q.text, targetStage: "expert_review" });
}

function impactDraft(ctx: CopilotContext, q: CopilotQuestion): AnswerDraft {
  const scenario = pickScenario(ctx, q);
  const result: ImpactResult = analyzeImpact(scenario, ctx.impactCtx);
  const rec = RECOMMENDATION_LABEL[result.recommendation];
  return {
    answer: compose([
      `**${scenario.title} → ${rec} (severity ${result.severity}).**`,
      `**Why**\n${result.rationale}`,
      block("Affected artifacts", result.affectedArtifacts.slice(0, 8).map((a) => `${a.title} (${a.artifactType}) — ${a.impactType.replace(/_/g, " ")}`)),
      result.ruleViolations.length ? block("Rule violations involved", result.ruleViolations.map((v) => `${v.ruleCode}: ${v.message}`)) : "",
      block("Required updates", result.requiredActions.slice(0, 6).map((a) => a.title)),
      block("Recommended next action", [result.recommendation === "do_not_proceed" ? "Do not proceed for Rev 0.1 — reconcile scope/rules first." : "Create a revision change and update the affected artifacts."]),
      block("Related artifacts", ["Impact Analysis", "Revision Manager"]),
    ]),
    confidence: "high",
    grounding: [g("impact_result", scenario.id, scenario.title, `${result.affectedArtifacts.length} artifact(s) affected; ${rec}.`), groundReadiness(ctx)],
    relatedNodeIds: result.affectedArtifacts.map((a) => a.nodeId),
    ruleResultIds: result.ruleViolations.map((v) => v.ruleCode),
    impactScenarioIds: [scenario.id],
    warnings: result.recommendation === "do_not_proceed" ? ["This change is not recommended for Rev 0.1."] : [],
    nextActions: result.requiredActions.slice(0, 5).map((a) => a.title),
  };
}

// ---------- scope creep ----------

const SCOPE_ALTERNATIVES: [RegExp, string, string][] = [
  [/battery|charger/, "avoid for Rev 0.1", "Keep USB-first. If needed, build a separate battery feasibility prototype so it does not gate the sensing MVP."],
  [/pod|wireless/, "defer", "Use a passive QR/NFC marker or a wired probe instead of active wireless pods."],
  [/automation|relay|valve|actuat/, "avoid", "Ship recommendation-only alerts, not automation — actuation adds mains/safety scope."],
  [/camera/, "defer", "Use manual photos in the app later (outside the hardware MVP), not an on-board camera."],
  [/\bph\b|\bec\b|conductivity|co2/, "test separately", "Prototype pH/EC/CO2 on the bench separately; they are not part of the Rev 0.1 sensing set."],
  [/solar/, "avoid", "Solar adds power and enclosure complexity — defer beyond the MVP."],
];

function scopeCreepDraft(ctx: CopilotContext, q: CopilotQuestion): AnswerDraft {
  const t = q.text.toLowerCase();
  const alt = SCOPE_ALTERNATIVES.find(([re]) => re.test(t));
  const scopeRules = ctx.ruleResults.filter((r) => /SCOPE|PWR-006|PWR-007|COMP-003/.test(r.ruleCode));
  const verdict = alt ? alt[1] : "keep out of Rev 0.1 scope";
  const smallest = alt ? alt[2] : "Prototype it separately so it does not gate the sensing MVP.";
  // Also run the impact scenario if one matches.
  const impact = /battery|pod|light|camera/.test(t) ? impactDraft(ctx, q) : null;
  return {
    answer: compose([
      `**Recommendation: ${verdict} for the Bloomii MVP.**`,
      `**Why**\nThe MVP is a USB-powered sensing device (soil + temp/RH + optional light). Adding this expands power, compliance, enclosure and FMEA scope.`,
      block("Cited rules / exclusions", scopeRules.length ? scopeRules.map((r) => `${r.ruleCode}: ${r.title} (${r.status})`) : ["Scope is governed by the MVP decision set."]),
      block("Smallest safe alternative", [smallest]),
      impact ? block("If you proceed anyway (impact)", [impact.answer.split("\n")[0].replace(/\*\*/g, "")]) : "",
      block("Related artifacts", ["Design Rules", "Compliance Pre-Check", "Decisions"]),
    ]),
    confidence: "high",
    grounding: [...scopeRules.slice(0, 4).map(groundRule), g("scope_decision", "mvp_scope", "MVP scope", "Sensing-only, USB-powered, no automation/mains/battery-first.")],
    relatedNodeIds: impact?.relatedNodeIds ?? [],
    ruleResultIds: scopeRules.map((r) => r.ruleCode),
    impactScenarioIds: impact?.impactScenarioIds ?? [],
    warnings: ["Adding out-of-scope features risks the Rev 0.1 timeline and compliance profile."],
    nextActions: [smallest],
  };
}

// ---------- subsystem reviews ----------

function checklistReview(ctx: CopilotContext, title: string, checks: [string, boolean][], relatedRuleCodes: string[], nodeKw: string[]): AnswerDraft {
  const pass = checks.filter(([, ok]) => ok).length;
  const gaps = checks.filter(([, ok]) => !ok).map(([label]) => label);
  const rules = ctx.ruleResults.filter((r) => relatedRuleCodes.includes(r.ruleCode));
  const failing = rules.filter((r) => r.status === "fail");
  const nodes = nodesByKeyword(ctx, nodeKw, ["block", "connector"]).slice(0, 4);
  return {
    answer: compose([
      `**${title}: ${pass}/${checks.length} checks pass.**`,
      block("Checks", checks.map(([label, ok]) => `${ok ? "✓" : "✗"} ${label}`)),
      block("Gaps", gaps.length ? gaps : ["No gaps in the captured data."]),
      block("Related design rules", rules.length ? rules.map((r) => `${r.ruleCode}: ${r.status}`) : ["No specific rules."]),
      block("Next action", gaps.length ? [`Close: ${gaps.slice(0, 3).join("; ")}.`] : ["Looks consistent — keep it under expert review."]),
    ]),
    confidence: "medium",
    grounding: [...failing.map(groundRule), ...nodes.map((n) => g("graph_node", n.id, n.label, n.title))],
    relatedNodeIds: nodes.map((n) => n.id),
    ruleResultIds: rules.map((r) => r.ruleCode),
    impactScenarioIds: [],
    warnings: failing.length ? [`${failing.length} related rule(s) failing.`] : [],
    nextActions: gaps.slice(0, 4),
  };
}

function ruleFail(ctx: CopilotContext, code: string): boolean {
  const r = ctx.ruleResults.find((x) => x.ruleCode === code);
  return r ? r.status === "fail" : false;
}

// ---------- power / sensor / feedback specials ----------

function powerDraft(ctx: CopilotContext): AnswerDraft {
  const consumers = ctx.input.powerConsumers;
  const peak = consumers.reduce((m, c) => Math.max(m, c.peakCurrentMa), 0);
  return {
    answer: compose([
      `**Power budget review.**`,
      block("Evidence", [
        consumers.length ? `${consumers.length} consumer(s) captured; peak ~${peak} mA.` : "No power consumers captured — the budget is unknown.",
        `USB-first, 3.3V rail; regulator margin depends on the captured assumptions.`,
      ]),
      block("Gaps / unknowns", [
        peak > 0 ? "ESP32 peak-current assumption present." : "ESP32 peak-current assumption is missing.",
        ruleFail(ctx, "RULE-PWR-004") ? "RULE-PWR-004 failing: peak-current budget incomplete." : "Peak-current budget present.",
        ruleFail(ctx, "RULE-PWR-003") ? "RULE-PWR-003 failing: 3.3V rail not defined." : "3.3V rail defined.",
      ]),
      block("Tests required", ["Bench power test at Wi-Fi transmit peak; brownout check under load."]),
      block("Related artifacts", ["Electrical Budget", "Design Rules"]),
    ]),
    confidence: "medium",
    grounding: [groundReadiness(ctx), ...ctx.ruleResults.filter((r) => /PWR/.test(r.ruleCode) && r.status === "fail").map(groundRule)],
    relatedNodeIds: [],
    ruleResultIds: ctx.ruleResults.filter((r) => /PWR/.test(r.ruleCode) && r.status === "fail").map((r) => r.ruleCode),
    impactScenarioIds: [],
    warnings: peak === 0 ? ["No current budget — sizing is unverified."] : [],
    nextActions: ["Complete the electrical budget and run a peak-load power test."],
  };
}

function feedbackDraft(ctx: CopilotContext): AnswerDraft {
  const f = feedback(ctx);
  const blocking = ctx.input.expertFeedbackItems.filter((i) => (i.severity === "critical" || i.severity === "major") && !["accepted", "implemented", "verified", "rejected", "deferred"].includes(i.status));
  return {
    answer: compose([
      `**${f.unresolvedMajorOrCritical} major/critical expert feedback item(s) unresolved (${f.unresolvedCritical} critical).**`,
      block("Counts", [`Total ${f.total}. By status: ${Object.entries(f.byStatus).filter(([, n]) => n).map(([k, n]) => `${k} ${n}`).join(", ") || "none"}.`]),
      block("Blocking PCB", blocking.length ? blocking.map((i) => `${i.feedbackCode}: ${i.title} (${i.severity})`) : ["No feedback is blocking PCB."]),
      block("Actions required", [f.unresolvedCritical ? "Resolve or explicitly accept the critical feedback before PCB." : "Record decisions for the major feedback."]),
      block("Response document", [f.total ? "Ensure the expert-review response log is up to date before a Rev 0.2 release." : "No feedback imported yet."]),
    ]),
    confidence: f.total ? "high" : "medium",
    grounding: [groundReadiness(ctx), ...blocking.slice(0, 4).map((i) => g("expert_feedback", i.id, i.feedbackCode, `${i.title} (${i.severity}, ${i.status}).`))],
    relatedNodeIds: blocking.map((i) => `expert_feedback:${i.id}`),
    ruleResultIds: ["RULE-EXP-001", "RULE-EXP-002"],
    impactScenarioIds: [],
    warnings: f.unresolvedCritical ? ["Unresolved critical expert feedback blocks PCB."] : [],
    nextActions: ["Triage and resolve unresolved expert feedback."],
  };
}

// ---------- helpers ----------

function simpleDraft(answer: string, confidence: Confidence, grounding: Grounding[]): AnswerDraft {
  return { answer, confidence, grounding, relatedNodeIds: [], ruleResultIds: [], impactScenarioIds: [], warnings: [], nextActions: [] };
}

function nextActionsDraft(ctx: CopilotContext): AnswerDraft {
  const acts = ctx.cockpit.nextActions;
  return {
    answer: compose([
      `**Recommended next hardware actions (${acts.length}):**`,
      block("Actions", acts.slice(0, 8).map((a) => `(${a.priority} · ${a.estimatedStage.replace(/_/g, " ")}) ${a.title} → ${a.suggestedOutput}`)),
      block("Why", [ctx.cockpit.overallExpertReview.explanation]),
      block("Related artifacts", ["Execution Cockpit", "Design Rules"]),
    ]),
    confidence: "high",
    grounding: [groundReadiness(ctx)],
    relatedNodeIds: [],
    ruleResultIds: [],
    impactScenarioIds: [],
    warnings: [],
    nextActions: acts.slice(0, 6).map((a) => a.title),
  };
}

function outOfScopeDraft(): AnswerDraft {
  return {
    answer: compose([
      `**${OUT_OF_SCOPE_MESSAGE}**`,
      `**Hardware-adjacent note**\nIf your question touches device identity or telemetry fields, those hardware pieces are in scope — ask about the telemetry contract or device registry instead.`,
    ]),
    confidence: "high",
    grounding: [],
    relatedNodeIds: [],
    ruleResultIds: [],
    impactScenarioIds: [],
    warnings: [],
    nextActions: [],
  };
}

// ---------- dispatcher ----------

export function renderAnswer(intent: CopilotIntent, q: CopilotQuestion, ctx: CopilotContext): AnswerDraft {
  switch (intent) {
    case "pcb_readiness": return readinessDraft(ctx, "pcb_prep");
    case "expert_review_readiness": return readinessDraft(ctx, "expert_review");
    case "prototype_readiness": return readinessDraft(ctx, "prototype");
    case "pilot_readiness": return readinessDraft(ctx, "pilot");
    case "readiness_check": return readinessDraft(ctx, "overall");
    case "what_blocks_next_stage": return blocksDraft(ctx);
    case "explain_rule_failure": return ruleFailureDraft(ctx, q);
    case "explain_fmea_risk": return fmeaDraft(ctx, q);
    case "trace_requirement": return traceDraft(ctx, q);
    case "impact_question":
    case "remove_or_defer_feature":
    case "change_component":
    case "change_pin": return impactDraft(ctx, q);
    case "review_scope_creep": return scopeCreepDraft(ctx, q);
    case "review_power_budget": return powerDraft(ctx);
    case "review_expert_feedback": return feedbackDraft(ctx);
    case "generate_next_actions": return nextActionsDraft(ctx);
    case "review_soil_probe": return checklistReview(ctx, "Soil probe review", [
      ["One wired soil probe present", nodesByKeyword(ctx, ["soil"], ["block", "connector"]).length > 0],
      ["Connector power/signal/GND", !ruleFail(ctx, "RULE-SOIL-002")],
      ["Analog filter/protection", !ruleFail(ctx, "RULE-SOIL-003")],
      ["Soil ADC on ADC1 pin", !ruleFail(ctx, "RULE-ESP-005")],
      ["Dry/wet test present", !ruleFail(ctx, "RULE-SOIL-004")],
      ["Soil variation test", !ruleFail(ctx, "RULE-SOIL-005")],
      ["Relative categories (no false precision)", !ruleFail(ctx, "RULE-SOIL-006")],
      ["Missing/implausible handling", !ruleFail(ctx, "RULE-SOIL-007")],
    ], ["RULE-SOIL-001", "RULE-SOIL-002", "RULE-SOIL-003", "RULE-ESP-005", "RULE-SOIL-004", "RULE-SOIL-006"], ["soil"]);
    case "review_esp32": return checklistReview(ctx, "ESP32 review", [
      ["ESP32 module present", !ruleFail(ctx, "RULE-ESP-001")],
      ["Antenna keepout constraint", !ruleFail(ctx, "RULE-ESP-003")],
      ["Soil ADC on ADC1", !ruleFail(ctx, "RULE-ESP-005")],
      ["Debug/programming access", !ruleFail(ctx, "RULE-ESP-004")],
      ["Peak-current budget", !ruleFail(ctx, "RULE-PWR-004")],
      ["RSSI in telemetry", nodesByKeyword(ctx, ["rssi"], ["telemetry_field"]).length > 0],
      ["Radio compliance awareness", !ruleFail(ctx, "RULE-COMP-001")],
    ], ["RULE-ESP-001", "RULE-ESP-003", "RULE-ESP-005", "RULE-ESP-004", "RULE-PWR-004", "RULE-COMP-001"], ["esp32", "wifi", "mcu"]);
    case "review_enclosure": return checklistReview(ctx, "Enclosure review", [
      ["Temp/RH airflow", !ruleFail(ctx, "RULE-MECH-001")],
      ["Condensation path", !ruleFail(ctx, "RULE-MECH-002")],
      ["Light optical window", !ruleFail(ctx, "RULE-LIGHT-001")],
      ["Antenna clearance", !ruleFail(ctx, "RULE-MECH-003")],
      ["Soil cable strain relief", !ruleFail(ctx, "RULE-PCB-002")],
      ["USB water path", !ruleFail(ctx, "RULE-PCB-003")],
      ["Debug access after enclosure", !ruleFail(ctx, "RULE-DBG-004")],
    ], ["RULE-MECH-001", "RULE-MECH-002", "RULE-LIGHT-001", "RULE-MECH-003", "RULE-PCB-002"], ["enclosure"]);
    case "review_sensor_trust": return checklistReview(ctx, "Sensor trust review", [
      ["Calibration procedures exist", ctx.input.calibrationProcedures.length > 0],
      ["Data-quality rules exist", ctx.input.dataQualityRules.length > 0],
      ["Soil data-quality rule", ctx.input.dataQualityRules.some((r) => /soil/i.test(r.signal))],
      ["Sensor telemetry has status", nodesByKeyword(ctx, ["status"], ["telemetry_field"]).length > 0],
    ], ["RULE-SOIL-007", "RULE-TEL-003"], ["soil", "temp", "light"]);
    case "review_telemetry": return checklistReview(ctx, "Telemetry review", [
      ["payload_version present", !ruleFail(ctx, "RULE-TEL-001")],
      ["firmware_version present", !ruleFail(ctx, "RULE-TEL-002")],
      ["sensor_status present", !ruleFail(ctx, "RULE-TEL-003")],
      ["Freshness rules", !ruleFail(ctx, "RULE-TEL-004")],
      ["All fields have a source", !ruleFail(ctx, "RULE-TEL-005")],
    ], ["RULE-TEL-001", "RULE-TEL-005"], ["telemetry"]);
    case "review_firmware": return checklistReview(ctx, "Firmware review", [
      ["Pin map present", ctx.input.project.pinMap.length > 0],
      ["Handles sensor read failure", !ruleFail(ctx, "RULE-FW-002")],
      ["Wi-Fi reconnect/heartbeat", !ruleFail(ctx, "RULE-FW-003")],
    ], ["RULE-FW-001", "RULE-FW-002", "RULE-FW-003"], ["esp32"]);
    case "review_tests": return traceDraft(ctx, q);
    case "generate_expert_prompt":
    case "generate_pcb_designer_prompt": return simpleDraft(intent === "generate_expert_prompt" ? "**Generated an expert-review prompt** from the current architecture, revision, risks, FMEA, electrical/mechanical assumptions and review questions. Use the action card below to copy or export it." : "**Generated a PCB designer prompt** from the required blocks, pin map, PCB constraints, component mapping, debug/test requirements, environmental constraints, exclusions and current blockers. Use the action card below to copy or export it.", "high", [groundReadiness(ctx)]);
    case "out_of_scope": return outOfScopeDraft();
    default: return readinessDraft(ctx, "overall");
  }
}
