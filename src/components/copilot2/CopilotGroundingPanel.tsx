import { BookOpen } from "lucide-react";
import { Badge, Card } from "@/components/ui";
import { GROUNDING_TYPE_LABEL, GROUNDING_TYPE_TONE, type CopilotAnswer } from "@/lib/copilot2";

export function CopilotGroundingPanel({ answer }: { answer: CopilotAnswer | null }) {
  return (
    <Card className="p-3">
      <div className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-slate-700"><BookOpen size={15} className="text-greenhouse-600" /> Based on</div>
      {!answer ? (
        <p className="text-xs text-slate-400">Ask a question to see the grounding for the answer.</p>
      ) : answer.grounding.length === 0 ? (
        <p className="text-xs text-slate-400">No specific sources for this answer.</p>
      ) : (
        <ul className="space-y-1.5">
          {answer.grounding.map((gr, i) => (
            <li key={i} className="text-xs">
              <div className="flex items-center gap-1.5"><Badge tone={GROUNDING_TYPE_TONE[gr.sourceType]}>{GROUNDING_TYPE_LABEL[gr.sourceType]}</Badge><span className="font-medium text-slate-700">{gr.label}</span></div>
              <div className="text-[11px] text-slate-500">{gr.summary}</div>
            </li>
          ))}
        </ul>
      )}
      {answer && (answer.ruleResultIds.length > 0 || answer.impactScenarioIds.length > 0 || answer.relatedNodeIds.length > 0) && (
        <div className="mt-2 space-y-1 border-t border-greenhouse-50 pt-2 text-[10px] text-slate-400">
          {answer.ruleResultIds.length > 0 && <div>Rules: {answer.ruleResultIds.join(", ")}</div>}
          {answer.impactScenarioIds.length > 0 && <div>Impact scenarios: {answer.impactScenarioIds.join(", ")}</div>}
          {answer.relatedNodeIds.length > 0 && <div>{answer.relatedNodeIds.length} related graph node(s)</div>}
        </div>
      )}
    </Card>
  );
}
