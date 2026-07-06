import type { Project } from "@/types/schema";
import { summarizeValidation, validateProject } from "@/lib/validation";
import type { ComponentLibraryEntry, ComponentMapping } from "@/lib/components";
import { evaluateComponentReadiness, mappingForBlock, summarizeComponentMapping } from "@/lib/components";
import type { EdaComponentMapping } from "@/lib/eda";
import { computeEdaReadiness, exportComponentMappingReport, exportKicadHandoffReadme, exportSkidlDraft } from "@/lib/eda";
import type { PcbBoardConfig, PcbConstraint } from "@/lib/pcb";
import { exportPcbConstraintsMarkdown, validatePcbConstraints } from "@/lib/pcb";
import type { FirmwareConfig } from "@/lib/firmware";
import { generateFirmwareBundle, validateFirmware } from "@/lib/firmware";
import type { TelemetryContract } from "@/lib/telemetry";
import { exportSchemaTs, exportTelemetryContractMarkdown, validateTelemetryContract } from "@/lib/telemetry";
import type { TestPlan } from "@/lib/testing";
import { coverageGaps, exportTestPlanMarkdown, risksWithoutCoverage, summarizeTestPlan } from "@/lib/testing";
import type { PilotDeps, PilotPack } from "@/lib/pilot";
import { blockingGates, bomReadinessWarnings, computePilotReadiness, evaluateRiskGates, exportPilotManufacturingPackMarkdown } from "@/lib/pilot";
import {
  buildSvg,
  exportExpertPrompt,
  exportMarkdown,
  exportPcbPrompt,
  exportProjectJson,
} from "@/lib/export";
import {
  buildDefaultBloomiiRequirements,
  computeCoverageSummary,
  type TraceabilityContext,
} from "@/lib/traceability";
import type {
  CategoryReadiness,
  CockpitReadiness,
  ConsistencyIssue,
  ExecutionFile,
  ExecutionManifest,
  NextAction,
  OverallReadiness,
  ReadinessStatus,
} from "./readinessTypes";
import { CATEGORY_LABEL, statusFor } from "./readinessTypes";

/** Everything the cockpit reads from the store. */
export interface CockpitDeps {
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
}

const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n)));

function pilotDepsOf(deps: CockpitDeps): PilotDeps {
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

// ---------- per-category readiness ----------

const REQUIRED_BLOCKS = ["esp32", "usb_power", "regulator", "temp_humidity", "soil_connector", "soil_protection", "debug_header"];

function architectureReadiness(deps: CockpitDeps): CategoryReadiness {
  const { project } = deps;
  const active = project.blocks.filter((b) => b.status !== "excluded");
  const missing = REQUIRED_BLOCKS.filter((id) => !active.some((b) => b.id === id));
  const results = validateProject(project);
  const counts = summarizeValidation(results);
  const forbidden = results.filter((r) => r.id.startsWith("forbidden_"));
  const blockers: string[] = [];
  for (const m of missing) blockers.push(`Missing required block: ${m}.`);
  if (counts.critical > 0) blockers.push(`${counts.critical} critical validation issue(s).`);
  for (const f of forbidden) blockers.push(`Excluded feature present: ${f.title}.`);
  const score = clamp(100 - missing.length * 15 - counts.critical * 30 - counts.error * 8 - forbidden.length * 20 - (project.reviewQuestions.length ? 0 : 10));
  return {
    category: "architecture",
    label: CATEGORY_LABEL.architecture,
    score,
    status: statusFor(score, blockers),
    blockers,
    warnings: counts.error ? [`${counts.error} error-level validation finding(s).`] : [],
    nextActions: missing.map((m) => `Add the missing ${m} block.`),
    linkedSections: ["architecture", "blocks", "validation"],
  };
}

function validationReadiness(deps: CockpitDeps): CategoryReadiness {
  const results = validateProject(deps.project);
  const counts = summarizeValidation(results);
  const blockers = counts.critical > 0 ? [`${counts.critical} critical electrical issue(s).`] : [];
  const score = clamp(100 - counts.critical * 40 - counts.error * 15 - counts.warning * 4);
  return {
    category: "validation",
    label: CATEGORY_LABEL.validation,
    score,
    status: statusFor(score, blockers),
    blockers,
    warnings: counts.error ? [`${counts.error} error(s), ${counts.warning} warning(s).`] : counts.warning ? [`${counts.warning} warning(s).`] : [],
    nextActions: counts.critical + counts.error > 0 ? ["Resolve critical/error findings in the Validation panel."] : [],
    linkedSections: ["validation"],
  };
}

function componentMappingReadiness(deps: CockpitDeps): CategoryReadiness {
  const s = summarizeComponentMapping(deps.project, deps.componentLibrary, deps.componentMappings);
  const issues = evaluateComponentReadiness(deps.project, deps.componentLibrary, deps.componentMappings);
  const errors = issues.filter((i) => i.severity === "error");
  const warnings = issues.filter((i) => i.severity === "warning").map((i) => i.message);
  const score = clamp((s.criticalComponentsTotal ? (s.criticalComponentsSelected / s.criticalComponentsTotal) * 70 : 40) + (s.exactPartsMissing === 0 ? 30 : 0) - s.exactPartsMissing * 5);
  const nextActions: string[] = [];
  const unmapped = (id: string) => {
    const m = mappingForBlock(deps.componentMappings, id);
    return !m?.selectedEntryId && !m?.manualOverride?.trim();
  };
  if (unmapped("esp32")) nextActions.push("Select an exact ESP32 module (or mark it TODO for the electronics expert).");
  if (errors.some((e) => e.id === "usbc_no_footprint")) nextActions.push("Choose a USB-C connector candidate or ask a PCB designer for a footprint.");
  if (unmapped("regulator")) nextActions.push("Select the 3.3V regulator (or mark it TODO for the electronics expert).");
  if (unmapped("soil_connector")) nextActions.push("Add a soil probe connector candidate before PCB layout.");
  return {
    category: "component_mapping",
    label: CATEGORY_LABEL.component_mapping,
    score,
    status: statusFor(Math.max(score, 45), []), // candidates always exist → at least "developing"
    blockers: [],
    warnings: [...new Set(warnings)],
    nextActions,
    linkedSections: ["componentMapping", "eda"],
  };
}

function edaReadiness(deps: CockpitDeps): CategoryReadiness {
  const r = computeEdaReadiness(deps.project, deps.edaMappings);
  const score = clamp((r.skidlReady ? 30 : 0) + (r.kicadScaffoldReady ? 40 : 0) + r.mappingCompleteness * 0.3);
  const warnings: string[] = [];
  if (!r.kicadScaffoldReady) warnings.push("KiCad scaffold not fully ready — resolve mapping warnings.");
  if (!r.experimentalKicadReady) warnings.push("Experimental KiCad schematic not recommended yet (mappings too uncertain).");
  return {
    category: "eda_export",
    label: CATEGORY_LABEL.eda_export,
    score,
    status: statusFor(score, []),
    blockers: [],
    warnings,
    nextActions: ["Export the SKiDL draft + KiCad handoff scaffold and review the mapping warnings."],
    linkedSections: ["eda"],
  };
}

function pcbReadiness(deps: CockpitDeps): CategoryReadiness {
  const issues = validatePcbConstraints(deps.pcbConstraints, deps.pcbBoard);
  const critical = issues.filter((i) => i.severity === "critical");
  const blockers = critical.map((i) => i.message);
  const score = clamp(100 - issues.length * 10 - critical.length * 20);
  return {
    category: "pcb_constraints",
    label: CATEGORY_LABEL.pcb_constraints,
    score,
    status: statusFor(score, blockers),
    blockers,
    warnings: issues.filter((i) => i.severity !== "critical").map((i) => i.message),
    nextActions: issues.length ? ["Complete the PCB constraint families (antenna, power, sensor, soil analog, debug, enclosure)."] : [],
    linkedSections: ["pcbConstraints"],
  };
}

function firmwareReadiness(deps: CockpitDeps): CategoryReadiness {
  const issues = validateFirmware(deps.project, deps.firmwareConfig);
  const critical = issues.filter((i) => i.severity === "critical");
  const warn = issues.filter((i) => i.severity === "warning");
  const blockers = critical.map((i) => i.message);
  const score = clamp(critical.length ? 25 : 100 - warn.length * 6);
  return {
    category: "firmware",
    label: CATEGORY_LABEL.firmware,
    score,
    status: statusFor(score, blockers),
    blockers,
    warnings: warn.map((i) => i.message),
    nextActions: critical.length ? ["Fix the firmware pin map (soil ADC must be ADC1-capable) and re-validate."] : ["Generate the PlatformIO skeleton and confirm the pin map."],
    linkedSections: ["firmware"],
  };
}

function telemetryReadiness(deps: CockpitDeps): CategoryReadiness {
  const issues = validateTelemetryContract(deps.project, deps.telemetryContract);
  const critical = issues.filter((i) => i.severity === "critical");
  const blockers = critical.map((i) => i.message);
  const score = clamp(critical.length ? 25 : 90 - issues.filter((i) => i.severity === "warning").length * 4);
  return {
    category: "telemetry",
    label: CATEGORY_LABEL.telemetry,
    score,
    status: statusFor(score, blockers),
    blockers,
    warnings: issues.filter((i) => i.severity === "warning").map((i) => i.message),
    nextActions: ["Align backend/app teams on the telemetry contract + schema."],
    linkedSections: ["telemetryContract"],
  };
}

function testingReadiness(deps: CockpitDeps): CategoryReadiness {
  const sum = summarizeTestPlan(deps.testPlan);
  const gaps = coverageGaps(deps.testPlan);
  const uncoveredRisks = risksWithoutCoverage(deps.project, deps.testPlan);
  const stages = new Set(deps.testPlan.testPhases.map((p) => p.stage));
  const hasAllPhases = ["module_prototype", "pcb_bringup", "enclosure_test", "greenhouse_test", "pilot_precheck"].every((s) => stages.has(s as never));
  const score = clamp((hasAllPhases ? 60 : 0) + (gaps.length === 0 ? 25 : 0) + (uncoveredRisks.length === 0 ? 15 : 0));
  const warnings: string[] = [];
  if (gaps.length) warnings.push(`Coverage gaps: ${gaps.map((g) => g.label).join(", ")}.`);
  if (uncoveredRisks.length) warnings.push(`${uncoveredRisks.length} risk(s) without test coverage.`);
  return {
    category: "testing",
    label: CATEGORY_LABEL.testing,
    score,
    status: statusFor(score, []),
    blockers: [],
    warnings,
    nextActions: [`Run the module prototype tests before a custom PCB (${sum.passed}/${sum.total} passed).`],
    linkedSections: ["testPlan"],
  };
}

function pilotReadiness(deps: CockpitDeps): CategoryReadiness {
  const pd = pilotDepsOf(deps);
  const pr = computePilotReadiness(pd, deps.pilotPack);
  const gates = evaluateRiskGates(pd, deps.pilotPack.riskGates);
  const blocking = blockingGates(gates);
  const blockers = blocking.map((g) => `Stop gate active: ${g.title}.`);
  const bomWarn = bomReadinessWarnings(pd);
  return {
    category: "pilot_pack",
    label: CATEGORY_LABEL.pilot_pack,
    score: pr.total,
    status: statusFor(pr.total, blockers),
    blockers,
    warnings: bomWarn.slice(0, 4),
    nextActions: blocking.length ? ["Keep the pilot pack a DRAFT until the first PCB bring-up passes."] : ["Confirm greenhouse stability before ordering pilot units."],
    linkedSections: ["pilotPack"],
  };
}

// ---------- overall ----------

function overallReadiness(cats: CategoryReadiness[]): OverallReadiness {
  const by = (id: string) => cats.find((c) => c.category === id)!;
  const reviewCluster = ["architecture", "validation", "component_mapping", "eda_export", "pcb_constraints", "firmware", "telemetry"].map(by);
  const blocked = reviewCluster.some((c) => c.status === "blocked");
  const score = clamp(reviewCluster.reduce((a, c) => a + c.score, 0) / reviewCluster.length);
  const status: ReadinessStatus = blocked ? "blocked" : statusFor(score, []);

  const testing = by("testing");
  const prototypeStatus: ReadinessStatus = by("architecture").status === "blocked" ? "blocked" : testing.status;
  const pilotStatus = by("pilot_pack").status;

  const phrase: Record<ReadinessStatus, string> = {
    not_started: "not started",
    weak: "still weak",
    developing: "developing",
    review_ready: "ready for expert review",
    blocked: "blocked",
  };
  const label = blocked
    ? "Blocked — resolve the blocking issues below. Not ready for PCB manufacture."
    : status === "review_ready"
      ? "Ready for expert review. NOT ready for PCB manufacture — a qualified engineer must review first."
      : "Developing — keep building toward an expert-review-ready package. Not ready for PCB manufacture.";

  return { status, headline: `is ${phrase[status]}`, label, score, prototypeStatus, pilotStatus };
}

// ---------- next actions ----------

function buildNextActions(deps: CockpitDeps, cats: CategoryReadiness[]): NextAction[] {
  const out: NextAction[] = [];
  const push = (text: string, priority: NextAction["priority"], category: NextAction["category"]) => {
    if (!out.some((a) => a.text === text)) out.push({ id: `na_${out.length}`, text, priority, category });
  };
  const cat = (id: string) => cats.find((c) => c.category === id)!;

  // High-priority: category blockers first.
  for (const c of cats) if (c.status === "blocked") for (const b of c.blockers.slice(0, 2)) push(`Resolve: ${b}`, "high", c.category);

  // Component-specific actions.
  cat("component_mapping").nextActions.forEach((t) => push(t, "high", "component_mapping"));

  // Light sensor decision.
  const light = deps.project.decisions.find((d) => d.id === "light_sensor");
  if (light && (light.status === "open" || light.status === "test_soon")) push("Decide whether the light sensor stays in Rev 0.1 after a saturation test.", "medium", "architecture");

  // Export expert pack when architecture + validation are clean.
  if (cat("architecture").status === "review_ready" && cat("validation").status === "review_ready") push("Export the expert-review pack and send it to an electronics engineer.", "medium", "overall_review_readiness");

  // Always-on prototype-first guidance.
  push("Run the module prototype tests before committing to a custom PCB.", "low", "testing");
  push("Generate the PlatformIO firmware skeleton and validate the pin map.", "low", "firmware");
  push("Align backend/app teams on the telemetry contract.", "low", "telemetry");

  // Pilot guard.
  if (cat("pilot_pack").status === "blocked") push("Do not create a pilot batch until the first PCB bring-up passes.", "high", "pilot_pack");

  const order = { high: 0, medium: 1, low: 2 };
  return out.sort((a, b) => order[a.priority] - order[b.priority]).slice(0, 7);
}

// ---------- cross-module consistency ----------

const EXCLUDED_KEYWORDS = ["camera", "ph", "ec", "co2", "relay", "mains", "valve", "fan", "grow light", "solar", "gateway", "pod"];

function consistencyChecks(deps: CockpitDeps): ConsistencyIssue[] {
  const out: ConsistencyIssue[] = [];
  const add = (id: string, severity: ConsistencyIssue["severity"], area: string, message: string, recommendation: string) => out.push({ id, severity, area, message, recommendation });

  // 1. Hardware sensors ↔ telemetry fields.
  validateTelemetryContract(deps.project, deps.telemetryContract)
    .filter((i) => i.id.startsWith("hw_field_missing") || i.id === "soil_status_no_raw")
    .forEach((i, n) => add(`sensors_telemetry_${n}`, "error", "Sensors ↔ Telemetry", i.message, i.recommendation));

  // 2. Pin map ↔ firmware skeleton.
  validateFirmware(deps.project, deps.firmwareConfig)
    .filter((i) => ["soil_on_adc2", "no_soil_adc", "no_i2c"].includes(i.id))
    .forEach((i, n) => add(`pinmap_fw_${n}`, i.severity === "critical" ? "error" : "warning", "Pin map ↔ Firmware", i.message, i.recommendation));

  // 3. Test plan ↔ top risks.
  const uncovered = risksWithoutCoverage(deps.project, deps.testPlan);
  if (uncovered.length) add("testplan_risks", "warning", "Test plan ↔ Risks", `${uncovered.length} risk(s) not covered by any test case.`, "Link test cases to the uncovered risks.");

  // 4. Excluded features ↔ downstream artifacts.
  const excluded = deps.project.hardExclusions.map((x) => x.toLowerCase());
  const telemetryFieldNames = [...deps.telemetryContract.telemetryFields, ...deps.telemetryContract.statusFields].map((f) => f.name.toLowerCase());
  for (const kw of EXCLUDED_KEYWORDS) {
    if (!excluded.some((e) => e.includes(kw))) continue;
    if (telemetryFieldNames.some((n) => n.includes(kw))) add(`excluded_telemetry_${kw}`, "error", "Excluded ↔ Telemetry", `Excluded feature "${kw}" appears in a telemetry field.`, "Remove the field for the excluded feature.");
    if (deps.project.bom.some((b) => b.candidatePart.toLowerCase().includes(kw))) add(`excluded_bom_${kw}`, "error", "Excluded ↔ BOM", `Excluded feature "${kw}" appears in the BOM.`, "Remove the excluded part from the BOM.");
  }

  // 5. Component mapping ↔ EDA export (critical blocks).
  for (const id of ["esp32", "usb_power", "regulator"]) {
    const comp = mappingForBlock(deps.componentMappings, id);
    const compSelected = !!comp?.selectedEntryId || !!comp?.manualOverride?.trim();
    const eda = deps.edaMappings.find((m) => m.blockId === id);
    if (compSelected && eda && eda.mappingConfidence === "unmapped") add(`comp_eda_${id}`, "warning", "Component ↔ EDA", `${id} is selected in Component Mapping but unmapped in the EDA layer.`, "Sync the EDA symbol/footprint mapping.");
  }

  // 6. Decisions ↔ block status.
  for (const d of deps.project.decisions) {
    if (d.status !== "avoid_for_now") continue;
    for (const bid of d.relatedBlocks) {
      const block = deps.project.blocks.find((b) => b.id === bid);
      if (block && block.status === "required") add(`decision_block_${d.id}_${bid}`, "warning", "Decisions ↔ Blocks", `Decision "${d.title}" is avoid-for-now but block "${block.name}" is required.`, "Reconcile the decision with the block status.");
    }
  }

  // 7. Requirements ↔ traceability (must-requirement coverage).
  const traceCtx: TraceabilityContext = {
    project: deps.project,
    telemetryContract: deps.telemetryContract,
    testPlan: deps.testPlan,
    pcbConstraints: deps.pcbConstraints,
  };
  const traceSummary = computeCoverageSummary(buildDefaultBloomiiRequirements(), traceCtx, []);
  if (traceSummary.mustUncovered > 0) add("trace_must_coverage", "warning", "Requirements ↔ Traceability", `${traceSummary.mustUncovered} must requirement(s) are not yet covered (implemented + tested).`, "Open Traceability and close the must-requirement coverage gaps.");
  if (traceSummary.exclusionsVerified < traceSummary.exclusionsTotal) add("trace_exclusions", "error", "Requirements ↔ Traceability", `${traceSummary.exclusionsTotal - traceSummary.exclusionsVerified} scope-exclusion requirement(s) are not verified.`, "An excluded feature is present in required hardware — remove it.");

  return out;
}

// ---------- main ----------

/** Compute the full cockpit readiness view. */
export function computeCockpitReadiness(deps: CockpitDeps): CockpitReadiness {
  const categories = [
    architectureReadiness(deps),
    validationReadiness(deps),
    componentMappingReadiness(deps),
    edaReadiness(deps),
    pcbReadiness(deps),
    firmwareReadiness(deps),
    telemetryReadiness(deps),
    testingReadiness(deps),
    pilotReadiness(deps),
  ];
  const overall = overallReadiness(categories);
  categories.push({
    category: "overall_review_readiness",
    label: CATEGORY_LABEL.overall_review_readiness,
    score: overall.score,
    status: overall.status,
    blockers: categories.filter((c) => c.status === "blocked").flatMap((c) => c.blockers),
    warnings: [],
    nextActions: [],
    linkedSections: ["export", "copilot"],
  });

  const nextActions = buildNextActions(deps, categories);
  const consistency = consistencyChecks(deps);
  const blockingIssues = categories
    .filter((c) => c.category !== "overall_review_readiness")
    .flatMap((c) => c.blockers.map((b, i) => ({ id: `${c.category}_blk_${i}`, category: c.category, message: b, recommendation: c.nextActions[0] ?? "Resolve in the linked section." })));

  const topRisks = [...deps.project.risks]
    .sort((a, b) => severityRank(b.severity) - severityRank(a.severity))
    .slice(0, 5)
    .map((r) => ({ id: r.id, title: r.title, severity: r.severity }));

  const blockingDecisions = deps.project.decisions
    .filter((d) => d.status === "open" || d.status === "recommended_now")
    .map((d) => ({ id: d.id, title: d.title, status: d.status }));

  return { categories, overall, topRisks, blockingDecisions, blockingIssues, nextActions, consistency };
}

function severityRank(s: string): number {
  return { critical: 3, high: 2, medium: 1, low: 0 }[s] ?? 0;
}

// ---------- execution pack ----------

/** Build the decision log Markdown. */
function decisionLog(project: Project): string {
  const L: string[] = [`# Bloomii Decision Log (rev ${project.revision})`, ""];
  if (project.decisions.length === 0) L.push("_No decisions recorded._");
  for (const d of project.decisions) {
    L.push(`## ${d.title} — **${d.status}**`);
    L.push(`- Recommendation: ${d.currentRecommendation}`);
    L.push(`- Why it matters: ${d.whyItMatters}`);
    L.push(`- Smallest test: ${d.smallestTest}`);
    L.push("");
  }
  return L.join("\n");
}

/** Build the readiness summary Markdown from a computed cockpit view. */
function readinessSummary(project: Project, readiness: CockpitReadiness): string {
  const L: string[] = [`# Bloomii Execution Readiness Summary (rev ${project.revision})`, ""];
  L.push(`**Bloomii ${project.revision} ${readiness.overall.headline}.** ${readiness.overall.label}`, "");
  L.push("## Readiness by category", "", "| Category | Score | Status |", "| --- | --- | --- |");
  readiness.categories.forEach((c) => L.push(`| ${c.label} | ${c.score}% | ${c.status} |`));
  L.push("");
  if (readiness.blockingIssues.length) {
    L.push("## Blocking issues", "");
    readiness.blockingIssues.forEach((b) => L.push(`- ⛔ ${b.message} — ${b.recommendation}`));
    L.push("");
  }
  L.push("## Recommended next actions", "");
  readiness.nextActions.forEach((a) => L.push(`- (${a.priority}) ${a.text}`));
  L.push("");
  if (readiness.consistency.length) {
    L.push("## Cross-module consistency", "");
    readiness.consistency.forEach((c) => L.push(`- [${c.severity}] ${c.area}: ${c.message}`));
    L.push("");
  }
  return L.join("\n");
}

/** Generate every file in the full execution pack. */
export function generateExecutionPackFiles(deps: CockpitDeps): ExecutionFile[] {
  const { project } = deps;
  const readiness = computeCockpitReadiness(deps);
  const pd = pilotDepsOf(deps);
  return [
    { name: "hardware_review_pack.md", content: exportMarkdown(project, [], deps.componentLibrary, deps.componentMappings, deps.pcbConstraints, deps.firmwareConfig, deps.telemetryContract, deps.testPlan, deps.pilotPack) },
    { name: "schematic_sketch.svg", content: buildSvg(project, "system") },
    { name: "component_mapping_report.md", content: exportComponentMappingReport(project, deps.edaMappings) },
    { name: "skidl_draft.py", content: exportSkidlDraft(project, deps.edaMappings) },
    { name: "kicad_handoff_readme.md", content: exportKicadHandoffReadme(project, deps.edaMappings) },
    { name: "pcb_layout_constraints.md", content: exportPcbConstraintsMarkdown(project, deps.pcbConstraints, deps.pcbBoard) },
    { name: "firmware_skeleton.txt", content: generateFirmwareBundle(project, deps.firmwareConfig) },
    { name: "telemetry_contract.md", content: exportTelemetryContractMarkdown(deps.telemetryContract) },
    { name: "telemetry_schema.ts", content: exportSchemaTs(deps.telemetryContract) },
    { name: "prototype_test_plan.md", content: exportTestPlanMarkdown(deps.testPlan) },
    { name: "pilot_manufacturing_pack.md", content: exportPilotManufacturingPackMarkdown(deps.pilotPack, pd) },
    { name: "expert_review_prompt.txt", content: exportExpertPrompt(project) },
    { name: "pcb_designer_prompt.txt", content: exportPcbPrompt(project) },
    { name: "decision_log.md", content: decisionLog(project) },
    { name: "readiness_summary.md", content: readinessSummary(project, readiness) },
    { name: "project.json", content: exportProjectJson(project) },
  ];
}

/** Build the execution pack manifest. */
export function buildExecutionManifest(deps: CockpitDeps): ExecutionManifest {
  const readiness = computeCockpitReadiness(deps);
  const files = generateExecutionPackFiles(deps);
  const missing: string[] = [];
  if (readiness.categories.find((c) => c.category === "component_mapping")?.warnings.length) missing.push("Exact component parts (some are still TODO placeholders)");
  const inputsMissing = deps.pilotPack.requiredInputs.filter((r) => !r.provided).map((r) => r.label);
  missing.push(...inputsMissing);
  return {
    project: deps.project.projectName,
    revision: deps.project.revision,
    generatedAt: new Date().toISOString(),
    includedArtifacts: files.map((f) => f.name),
    missingArtifacts: [...new Set(missing)],
    criticalWarnings: readiness.blockingIssues.map((b) => b.message),
    recommendedNextActions: readiness.nextActions.map((a) => a.text),
  };
}

/** Single-file bundle of the whole execution pack (no zip dependency). */
export function generateExecutionPackBundle(deps: CockpitDeps): string {
  const files = generateExecutionPackFiles(deps);
  const manifest = buildExecutionManifest(deps);
  const L: string[] = [];
  L.push("############################################################################");
  L.push(`# Bloomii Full Execution Pack — ${deps.project.projectName} (rev ${deps.project.revision})`);
  L.push("# Expert-review + prototype + pilot-prep artifacts. NOT a manufacturing-ready release.");
  L.push("# Split each ===== FILE ===== block into its own file.");
  L.push("############################################################################", "");
  L.push("===== FILE: execution_pack_manifest.json =====", "", JSON.stringify(manifest, null, 2), "", "===== END FILE: execution_pack_manifest.json =====", "");
  for (const f of files) {
    L.push(`===== FILE: ${f.name} =====`, "", f.content, "", `===== END FILE: ${f.name} =====`, "");
  }
  return L.join("\n");
}
