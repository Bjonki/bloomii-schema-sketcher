import {
  CATEGORY_SECTION,
  type EngineeringBlocker,
  type EngineeringReadinessCategory,
  type NextHardwareAction,
  type ReadinessCategoryId,
} from "./cockpitTypes";
import type { CockpitInput } from "./engineeringReadinessEngine";

/**
 * Rank the recommended next hardware actions. Actions are staged so the founder
 * knows what to do now vs before expert review / PCB / bring-up / pilot.
 */
export function computeNextHardwareActions(
  categories: EngineeringReadinessCategory[],
  blockers: EngineeringBlocker[],
  input: CockpitInput,
): NextHardwareAction[] {
  const byId = new Map(categories.map((c) => [c.id, c]));
  const get = (id: ReadinessCategoryId) => byId.get(id);
  const notReady = (id: ReadinessCategoryId) => (get(id)?.status ?? "not_started") !== "review_ready";
  const isBlocked = (id: ReadinessCategoryId) => get(id)?.status === "blocked";

  const out: NextHardwareAction[] = [];
  const push = (a: Omit<NextHardwareAction, "id" | "relatedBlockers">, category: ReadinessCategoryId) => {
    if (out.some((x) => x.title === a.title)) return;
    const related = blockers.filter((b) => b.category === category).map((b) => b.message);
    out.push({ id: `nha_${out.length}`, relatedBlockers: related, ...a });
  };

  // Electrical budget.
  if (notReady("electrical_budget")) {
    push({ title: "Complete the electrical budget for ESP32 + sensors", whyItMatters: "Regulator and current assumptions gate PCB layout and brownout risk.", section: CATEGORY_SECTION.electrical_budget, priority: isBlocked("electrical_budget") ? "high" : "medium", estimatedStage: "before_pcb", suggestedOutput: "electrical_budget_report.md" }, "electrical_budget");
  }

  // Traceability.
  if (notReady("traceability")) {
    push({ title: "Link must requirements to test cases", whyItMatters: "Uncovered must requirements are a critical expert-review gap.", section: CATEGORY_SECTION.traceability, priority: isBlocked("traceability") ? "high" : "medium", estimatedStage: "before_expert_review", suggestedOutput: "requirements_traceability_matrix.md" }, "traceability");
  }

  // Component mapping (soil probe connector etc.).
  if (notReady("component_mapping")) {
    push({ title: "Resolve soil probe connector + critical component mapping", whyItMatters: "Critical parts must be selected or explicitly assigned before PCB.", section: CATEGORY_SECTION.component_mapping, priority: isBlocked("component_mapping") ? "high" : "medium", estimatedStage: "before_pcb", suggestedOutput: "component_mapping_report.md" }, "component_mapping");
  }

  // Mechanical airflow.
  if (notReady("mechanical_enclosure")) {
    push({ title: "Add temp/RH enclosure airflow + antenna clearance constraints", whyItMatters: "Airflow and antenna clearance affect sensor accuracy and Wi-Fi range.", section: CATEGORY_SECTION.mechanical_enclosure, priority: isBlocked("mechanical_enclosure") ? "high" : "medium", estimatedStage: "before_pcb", suggestedOutput: "mechanical_requirements.md" }, "mechanical_enclosure");
  }

  // Sensor quality.
  if (notReady("sensor_quality")) {
    push({ title: "Define calibration + data-quality rules for soil / temp / RH", whyItMatters: "Bloomii must never blindly trust raw sensor readings.", section: CATEGORY_SECTION.sensor_quality, priority: isBlocked("sensor_quality") ? "high" : "medium", estimatedStage: "before_greenhouse_test", suggestedOutput: "sensor_calibration_plan.md" }, "sensor_quality");
  }

  // FMEA mitigation.
  if (notReady("fmea")) {
    push({ title: "Generate an FMEA mitigation plan for the top risks", whyItMatters: "Unresolved critical failure modes block PCB and pilot.", section: CATEGORY_SECTION.fmea, priority: isBlocked("fmea") ? "high" : "medium", estimatedStage: "before_pcb", suggestedOutput: "fmea_mitigation_plan.md" }, "fmea");
  }

  // Revision release notes.
  if (notReady("revision_control")) {
    push({ title: "Create the current revision release notes", whyItMatters: "Release notes make the revision reviewable and traceable.", section: CATEGORY_SECTION.revision_control, priority: "medium", estimatedStage: "before_expert_review", suggestedOutput: "current_revision_release_notes.md" }, "revision_control");
  }

  // Export expert review pack.
  const expertReviewReady = ["architecture", "validation_rules", "traceability", "fmea"].every((id) => !isBlocked(id as ReadinessCategoryId));
  if (get("expert_feedback")?.status === "not_started" && expertReviewReady) {
    push({ title: "Export the expert-review pack and send it to an engineer", whyItMatters: "External review catches issues before you commit to a PCB.", section: CATEGORY_SECTION.overall_expert_review_readiness, priority: "medium", estimatedStage: "before_expert_review", suggestedOutput: "hardware_review_pack.md" }, "expert_feedback");
  }

  // Import expert feedback.
  if (get("expert_feedback")?.status === "not_started") {
    push({ title: "Import expert feedback after the review", whyItMatters: "Structured feedback drives the next revision.", section: CATEGORY_SECTION.expert_feedback, priority: "low", estimatedStage: "before_pcb", suggestedOutput: "expert_feedback_response_log.md" }, "expert_feedback");
  }

  // Bring-up checklist before boards arrive.
  if (input.prototypeDevices.length === 0 || input.bringupChecklist.length === 0) {
    push({ title: "Prepare the bring-up checklist before boards arrive", whyItMatters: "A ready checklist and device registry make bring-up fast and safe.", section: CATEGORY_SECTION.bringup, priority: "medium", estimatedStage: "before_bringup", suggestedOutput: "bringup_checklist.md" }, "bringup");
  }

  // Compliance awareness.
  if (get("compliance_precheck")?.status === "not_started" || isBlocked("compliance_precheck")) {
    push({ title: "Walk the compliance pre-check (awareness only)", whyItMatters: "Early awareness of RED/RoHS/EMC/labeling avoids expensive rework — this is not a compliance claim.", section: CATEGORY_SECTION.compliance_precheck, priority: isBlocked("compliance_precheck") ? "high" : "low", estimatedStage: "before_pilot", suggestedOutput: "compliance_precheck_report.md" }, "compliance_precheck");
  }

  // Pilot guard (always present, conservative).
  push({ title: "Do not create a pilot batch until first boards pass bring-up", whyItMatters: "Building a batch on unproven boards wastes money and time.", section: CATEGORY_SECTION.pilot_pack, priority: get("pilot_pack")?.status === "blocked" ? "high" : "low", estimatedStage: "before_pilot", suggestedOutput: "pilot_manufacturing_pack.md" }, "pilot_pack");

  const priorityRank = { high: 0, medium: 1, low: 2 };
  const stageRank = { now: 0, before_expert_review: 1, before_pcb: 2, before_bringup: 3, before_greenhouse_test: 4, before_pilot: 5 };
  return out.sort((a, b) => priorityRank[a.priority] - priorityRank[b.priority] || stageRank[a.estimatedStage] - stageRank[b.estimatedStage]).slice(0, 12);
}
