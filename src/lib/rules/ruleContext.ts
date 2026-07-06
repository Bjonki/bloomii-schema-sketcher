import type { CockpitInput } from "@/lib/cockpit";
import { buildGraphIndex, buildHardwareKnowledgeGraph } from "@/lib/graph";
import { currentRevision } from "@/lib/revisions";
import type { RuleContext, RuleStage, RuleSuppression } from "./ruleTypes";

/** Assemble the immutable evaluation context from the aggregated project state. */
export function buildRuleContext(
  input: CockpitInput,
  currentStage: RuleStage,
  suppressions: RuleSuppression[],
): RuleContext {
  const graph = buildHardwareKnowledgeGraph(input);
  const index = buildGraphIndex(graph);
  const rev = currentRevision(input.revisions, input.currentRevisionId);
  return {
    project: input.project,
    input,
    graph,
    index,
    currentRevision: rev,
    currentStage,
    decisions: input.project.decisions,
    suppressions,
  };
}
