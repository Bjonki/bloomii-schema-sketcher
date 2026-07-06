import { genId, nowIso } from "@/data/ids";
import { detectIntent } from "./copilotIntents";
import { renderAnswer } from "./copilotAnswerTemplates";
import { buildActionCards } from "./copilotActionEngine";
import type {
  CopilotAnswer,
  CopilotContext,
  CopilotProvider,
  CopilotQuestion,
} from "./copilotTypes";

export function buildQuestion(text: string, selectedNodeIds: string[] = [], currentPageContext = ""): CopilotQuestion {
  return {
    id: genId("q"),
    text,
    selectedNodeIds,
    currentPageContext,
    intent: detectIntent(text).intent,
    createdAt: nowIso(),
  };
}

function assemble(question: CopilotQuestion, context: CopilotContext): CopilotAnswer {
  const draft = renderAnswer(question.intent, question, context);
  const actionCards = buildActionCards(question.intent, question, context, draft);
  return {
    id: genId("ans"),
    questionId: question.id,
    intent: question.intent,
    answer: draft.answer,
    confidence: draft.confidence,
    grounding: draft.grounding,
    relatedNodeIds: draft.relatedNodeIds,
    ruleResultIds: draft.ruleResultIds,
    impactScenarioIds: draft.impactScenarioIds,
    actionCards,
    warnings: draft.warnings,
    nextActions: draft.nextActions,
    createdAt: nowIso(),
  };
}

/** Deterministic, fully-local provider grounded in the project data. */
export class RuleBasedEngineeringCopilotProvider implements CopilotProvider {
  name = "Rule-based engineering copilot (local)";
  async generateAnswer(question: CopilotQuestion, context: CopilotContext): Promise<CopilotAnswer> {
    return assemble(question, context);
  }
}

/**
 * Deterministic mock of an LLM provider. It reuses the grounded rule-based answer
 * and adds a short conversational preface — no network, no API key, no randomness.
 */
export class MockLLMEngineeringProvider implements CopilotProvider {
  name = "Mock LLM engineering copilot (offline)";
  async generateAnswer(question: CopilotQuestion, context: CopilotContext): Promise<CopilotAnswer> {
    const base = assemble(question, context);
    const preface = question.intent === "out_of_scope"
      ? ""
      : "Here's what the project data shows — grounded, and conservative about readiness:\n\n";
    return { ...base, answer: `${preface}${base.answer}` };
  }
}

/**
 * Interface-only stub for a future OpenAI-compatible provider. No API key is
 * required in this build; it deliberately does not call any external service.
 */
export interface OpenAICompatibleConfig {
  endpoint?: string;
  model?: string;
  /** Injected at runtime by the host; never stored here. */
  fetchImpl?: typeof fetch;
}

export class FutureOpenAICompatibleProvider implements CopilotProvider {
  name = "OpenAI-compatible provider (not configured)";
  constructor(private readonly config: OpenAICompatibleConfig = {}) {}
  async generateAnswer(question: CopilotQuestion, context: CopilotContext): Promise<CopilotAnswer> {
    // Not wired to any external API in this local-first build. Fall back to the
    // grounded local answer so the app never depends on network access.
    void this.config;
    return assemble(question, context);
  }
}

export type ProviderKind = "rule_based" | "mock_llm" | "future_openai";

export function getProvider(kind: ProviderKind): CopilotProvider {
  switch (kind) {
    case "mock_llm": return new MockLLMEngineeringProvider();
    case "future_openai": return new FutureOpenAICompatibleProvider();
    default: return new RuleBasedEngineeringCopilotProvider();
  }
}

/** Convenience: build a question, run the provider, return the answer. */
export async function askCopilot(text: string, context: CopilotContext, opts: { provider?: ProviderKind; selectedNodeIds?: string[]; pageContext?: string } = {}): Promise<{ question: CopilotQuestion; answer: CopilotAnswer }> {
  const question = buildQuestion(text, opts.selectedNodeIds ?? [], opts.pageContext ?? "");
  const provider = getProvider(opts.provider ?? "rule_based");
  const answer = await provider.generateAnswer(question, context);
  return { question, answer };
}
