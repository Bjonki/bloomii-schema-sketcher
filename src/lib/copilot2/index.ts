export * from "./copilotTypes";
export { detectIntent, SUGGESTED_QUESTIONS, type IntentDetection, type SuggestedQuestion } from "./copilotIntents";
export {
  buildCopilotContext,
  failingRules,
  criticalRuleFails,
  topFmeaRisks,
  traceSummary,
  traceGapCount,
  feedback,
  nodesByKeyword,
} from "./copilotGrounding";
export { renderAnswer, type AnswerDraft } from "./copilotAnswerTemplates";
export { buildActionCards } from "./copilotActionEngine";
export {
  buildQuestion,
  askCopilot,
  getProvider,
  RuleBasedEngineeringCopilotProvider,
  MockLLMEngineeringProvider,
  FutureOpenAICompatibleProvider,
  type OpenAICompatibleConfig,
  type ProviderKind,
} from "./copilotEngine";
export {
  generateExpertReviewPrompt,
  generatePcbDesignerPrompt,
  exportCopilotAnswerMarkdown,
  exportNextHardwareActionsMarkdown,
  exportReadinessAnswerMarkdown,
} from "./copilotPromptExports";
