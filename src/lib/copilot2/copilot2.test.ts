import { describe, expect, it } from "vitest";
import { buildDefaultCockpitInput } from "@/lib/cockpit";
import {
  askCopilot,
  buildCopilotContext,
  detectIntent,
  generateExpertReviewPrompt,
  generatePcbDesignerPrompt,
  exportCopilotAnswerMarkdown,
} from "./index";

function ctx() {
  return buildCopilotContext(buildDefaultCockpitInput(), "expert_review");
}

describe("intent detection", () => {
  it("routes common questions to the right intent", () => {
    expect(detectIntent("Are we ready for PCB prep?").intent).toBe("pcb_readiness");
    expect(detectIntent("What blocks Rev 0.1?").intent).toBe("what_blocks_next_stage");
    expect(detectIntent("Can we pilot now?").intent).toBe("pilot_readiness");
    expect(detectIntent("What tests cover soil moisture?").intent).toBe("trace_requirement");
    expect(detectIntent("Which expert comments are unresolved?").intent).toBe("review_expert_feedback");
    expect(detectIntent("Generate PCB designer prompt.").intent).toBe("generate_pcb_designer_prompt");
  });

  it("classifies business questions as out of scope", () => {
    expect(detectIntent("Should we charge €149?").intent).toBe("out_of_scope");
    expect(detectIntent("What is our go-to-market plan?").intent).toBe("out_of_scope");
    expect(detectIntent("How should we price the subscription?").intent).toBe("out_of_scope");
  });

  it("classifies scope-creep as scope review", () => {
    expect(detectIntent("What if we add a battery?").intent).toBe("review_scope_creep");
    expect(detectIntent("Can we add wireless smart pods?").intent).toBe("review_scope_creep");
  });
});

describe("copilot answers (rule-based provider)", () => {
  it("answers a PCB readiness question with grounding and never claims manufacturing-ready", async () => {
    const { answer } = await askCopilot("Are we ready for PCB prep?", ctx());
    expect(answer.intent).toBe("pcb_readiness");
    expect(answer.answer).toContain("PCB-prep readiness");
    expect(answer.answer.toLowerCase()).not.toContain("manufacturing-ready");
    expect(answer.grounding.length).toBeGreaterThan(0);
  });

  it("redirects out-of-scope questions", async () => {
    const { answer } = await askCopilot("How much should we charge customers?", ctx());
    expect(answer.intent).toBe("out_of_scope");
    expect(answer.answer).toContain("scoped to hardware engineering");
  });

  it("runs impact analysis for a change question and produces action cards", async () => {
    const { answer } = await askCopilot("What happens if we change the ESP32 module?", ctx());
    expect(answer.impactScenarioIds.length).toBeGreaterThan(0);
    expect(answer.actionCards.some((a) => a.type === "create_change_request")).toBe(true);
    // unsafe actions must be flagged for confirmation
    expect(answer.actionCards.find((a) => a.type === "create_change_request")?.safe).toBe(false);
  });

  it("recommends against adding a battery (scope creep)", async () => {
    const { answer } = await askCopilot("Can we add a battery charger?", ctx());
    expect(answer.intent).toBe("review_scope_creep");
    expect(answer.answer.toLowerCase()).toContain("avoid");
  });

  it("is deterministic for the same question", async () => {
    const c = ctx();
    const a = await askCopilot("What should we do next?", c);
    const b = await askCopilot("What should we do next?", c);
    expect(a.answer.answer).toBe(b.answer.answer);
  });
});

describe("copilot prompt exports", () => {
  it("generates grounded expert-review and PCB designer prompts", () => {
    const c = ctx();
    expect(generateExpertReviewPrompt(c)).toContain("Grounded engineering context");
    expect(generatePcbDesignerPrompt(c)).toContain("Grounded PCB context");
  });

  it("exports an answer to markdown", async () => {
    const { question, answer } = await askCopilot("What blocks Rev 0.1?", ctx());
    const md = exportCopilotAnswerMarkdown(answer, question.text);
    expect(md).toContain("Bloomii Copilot Answer");
    expect(md).toContain("Based on");
  });
});
