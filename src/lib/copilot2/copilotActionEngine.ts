import { genId } from "@/data/ids";
import type { AnswerDraft } from "./copilotAnswerTemplates";
import type { CopilotActionCard, CopilotContext, CopilotIntent, CopilotQuestion } from "./copilotTypes";

let counter = 0;
function card(type: CopilotActionCard["type"], label: string, detail: string, safe: boolean, payload: Record<string, string> = {}, section?: string): CopilotActionCard {
  return { id: `act_${counter++}_${genId("c")}`, type, label, detail, safe, payload, section };
}

/** Propose safe, grounded actions for an answer. Unsafe actions require confirmation. */
export function buildActionCards(intent: CopilotIntent, q: CopilotQuestion, ctx: CopilotContext, draft: AnswerDraft): CopilotActionCard[] {
  const out: CopilotActionCard[] = [];
  void q;
  void ctx;

  switch (intent) {
    case "impact_question":
    case "remove_or_defer_feature":
    case "change_component":
    case "change_pin": {
      const scenarioId = draft.impactScenarioIds[0] ?? "";
      out.push(card("run_impact", "Open in Impact Analysis", "Review the full affected-artifact map.", true, { scenarioId }, "impact"));
      out.push(card("generate_impact_report", "Export impact report", "Download the impact analysis markdown.", true, { scenarioId }, "impact"));
      out.push(card("create_change_request", "Create revision change request", "Draft a HardwareChange for this change (confirm required).", false, { scenarioId }, "revisions"));
      break;
    }
    case "explain_rule_failure": {
      const code = draft.ruleResultIds[0] ?? "";
      out.push(card("open_module", "Open the affected module", "Jump to the module to fix the rule.", true, { ruleCode: code }, "rules"));
      out.push(card("suppress_rule", "Suppress rule with rationale", "Accept the risk with a documented, time-boxed rationale (confirm required).", false, { ruleCode: code }, "rules"));
      out.push(card("create_test_suggestion", "Suggest a test case", "Add a test to cover the flagged gap.", true, { ruleCode: code }, "testPlan"));
      break;
    }
    case "explain_fmea_risk": {
      out.push(card("create_fmea_mitigation_suggestion", "Suggest an FMEA mitigation", "Draft a mitigation for the top risk.", true, {}, "fmea"));
      out.push(card("create_test_suggestion", "Suggest a covering test", "Add a test for the failure mode.", true, {}, "testPlan"));
      out.push(card("open_module", "Open FMEA", "Review the failure modes.", true, {}, "fmea"));
      break;
    }
    case "trace_requirement":
    case "review_tests": {
      out.push(card("add_traceability_link", "Suggest a traceability link", "Link the requirement to implementation/tests.", true, {}, "traceability"));
      out.push(card("create_test_suggestion", "Suggest a test case", "Add a verifying test.", true, {}, "testPlan"));
      out.push(card("open_module", "Open Traceability", "Review coverage gaps.", true, {}, "traceability"));
      break;
    }
    case "review_scope_creep": {
      out.push(card("run_impact", "Run impact analysis", "See what adding this would affect.", true, { scenarioId: draft.impactScenarioIds[0] ?? "" }, "impact"));
      out.push(card("mark_deferred", "Mark as deferred with rationale", "Record the scope decision (confirm required).", false, {}, "decisions"));
      out.push(card("open_module", "Open Compliance Pre-Check", "Check the compliance implications.", true, {}, "compliance"));
      break;
    }
    case "generate_expert_prompt": {
      out.push(card("create_expert_prompt", "Copy expert-review prompt", "Copy the generated prompt to the clipboard.", true, { promptType: "expert" }));
      out.push(card("open_module", "Open Review Pack", "Assemble the review package.", true, {}, "reviewPack"));
      break;
    }
    case "generate_pcb_designer_prompt": {
      out.push(card("generate_pcb_prompt", "Copy PCB designer prompt", "Copy the generated prompt to the clipboard.", true, { promptType: "pcb" }));
      out.push(card("open_module", "Open PCB Constraints", "Review the constraints for the designer.", true, {}, "pcbConstraints"));
      break;
    }
    case "review_expert_feedback":
      out.push(card("open_module", "Open Expert Feedback", "Triage the feedback.", true, {}, "expertReview"));
      break;
    case "out_of_scope":
      break;
    default: {
      out.push(card("export_blocker_report", "Export blocker report", "Download the stage-readiness blockers.", true, {}, "rules"));
      out.push(card("open_module", "Open Execution Cockpit", "See the full readiness view.", true, {}, "cockpit"));
      if (draft.impactScenarioIds.length === 0) out.push(card("open_module", "Open Design Rules", "Review the failing rules.", true, {}, "rules"));
      break;
    }
  }
  return out;
}
