import { OUT_OF_SCOPE_TERMS, type CopilotIntent } from "./copilotTypes";

const SCOPE_CREEP = /\b(camera|ph sensor|\bph\b|\bec\b|conductivity|co2|co₂|automation|relay|valve|actuat|battery|charger|solar|wireless pod|smart pod|\bpods?\b)\b/i;
const ADDY = /\b(add|include|require|put in|integrate|bring in)\b/i;

interface Rule { intent: CopilotIntent; test: RegExp }

// Order matters — first match wins (after out-of-scope + scope-creep gates).
const RULES: Rule[] = [
  { intent: "generate_expert_prompt", test: /\bexpert(-| )?review prompt\b|generate .*expert prompt|expert prompt/i },
  { intent: "generate_pcb_designer_prompt", test: /\bpcb (designer )?prompt\b|generate .*pcb prompt/i },
  { intent: "pcb_readiness", test: /\bpcb\b.*(ready|readiness|prep)|ready.*\bpcb\b|manufactur.*ready/i },
  { intent: "pilot_readiness", test: /\bpilot\b.*(ready|readiness|now|go)|can we pilot|ready.*pilot/i },
  { intent: "expert_review_readiness", test: /expert(-| )?review.*(ready|readiness)|ready.*expert(-| )?review/i },
  { intent: "prototype_readiness", test: /prototype.*(ready|readiness)|ready.*prototype/i },
  { intent: "what_blocks_next_stage", test: /what blocks|what.?s blocking|blockers?\b|blocking (rev|the)/i },
  { intent: "trace_requirement", test: /which requirements? (lack|have no|without)|requirements? (lack|without) tests|tests? (that )?cover|trace(ability)? (of|for)|what tests cover/i },
  { intent: "review_expert_feedback", test: /expert (feedback|comments?)|unresolved (feedback|comment)|which .*feedback/i },
  { intent: "explain_fmea_risk", test: /\bfmea\b|failure mode|top \d* ?(hardware )?risks?|biggest risks?/i },
  { intent: "explain_rule_failure", test: /why is .* (a )?blocker|explain (rule|the rule|why)|why (does|did) .* fail|rule (failure|violation)/i },
  { intent: "change_pin", test: /change .*(pin|adc)|move .*(pin|adc)|adc pin|pin ?map change/i },
  { intent: "change_component", test: /change .*(component|module|esp32|regulator|part)|replace .*(component|module|part|esp32|regulator)|swap .*(module|part)/i },
  { intent: "remove_or_defer_feature", test: /can (i|we) (remove|drop|defer|cut)|remove the|defer the|drop the/i },
  { intent: "impact_question", test: /what (if|happens if|would happen)|impact of|effect of|what breaks/i },
  { intent: "review_soil_probe", test: /soil( probe| moisture| sensor)?/i },
  { intent: "review_esp32", test: /esp32|antenna|wi-?fi module|\brf\b/i },
  { intent: "review_power_budget", test: /power (budget|draw|current)|regulator|\bcurrent\b|brownout|\bldo\b/i },
  { intent: "review_enclosure", test: /enclosure|mechanical|airflow|mounting|condensation|ingress/i },
  { intent: "review_sensor_trust", test: /sensor (trust|quality)|calibrat|data quality|plausib/i },
  { intent: "review_telemetry", test: /telemetry|payload|contract field/i },
  { intent: "review_firmware", test: /firmware|pin ?map|skeleton/i },
  { intent: "review_tests", test: /test plan|which tests|test coverage|review tests/i },
  { intent: "generate_next_actions", test: /what should we do( next)?|next (actions?|steps?)|what.?s next|recommend/i },
  { intent: "readiness_check", test: /\bready\b|readiness|are we (good|set)/i },
];

export interface IntentDetection {
  intent: CopilotIntent;
  scopeCreepTerm?: string;
}

export function detectIntent(text: string): IntentDetection {
  const t = text.toLowerCase();
  if (OUT_OF_SCOPE_TERMS.some((term) => t.includes(term))) return { intent: "out_of_scope" };

  const creep = SCOPE_CREEP.exec(t);
  if (creep && (ADDY.test(t) || /\brequired?\b|scope|should we|can we (add|use|include)|what about/i.test(t) || /battery|pod|camera|solar/i.test(t))) {
    return { intent: "review_scope_creep", scopeCreepTerm: creep[0] };
  }

  for (const r of RULES) if (r.test.test(t)) return { intent: r.intent };
  return { intent: "readiness_check" };
}

export interface SuggestedQuestion {
  text: string;
  hint: string;
}

export const SUGGESTED_QUESTIONS: SuggestedQuestion[] = [
  { text: "Are we ready for expert review?", hint: "expert_review_readiness" },
  { text: "Are we ready for PCB prep?", hint: "pcb_readiness" },
  { text: "What blocks Rev 0.1?", hint: "what_blocks_next_stage" },
  { text: "What are the top 5 hardware risks?", hint: "explain_fmea_risk" },
  { text: "Can we remove the light sensor?", hint: "remove_or_defer_feature" },
  { text: "What happens if we change the ESP32 module?", hint: "change_component" },
  { text: "What tests cover soil moisture?", hint: "trace_requirement" },
  { text: "Which requirements lack tests?", hint: "trace_requirement" },
  { text: "Which expert feedback blocks PCB?", hint: "review_expert_feedback" },
  { text: "What should we do next?", hint: "generate_next_actions" },
  { text: "Generate PCB designer prompt.", hint: "generate_pcb_designer_prompt" },
  { text: "Generate expert review prompt.", hint: "generate_expert_prompt" },
];
