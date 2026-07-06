import { useMemo, useState } from "react";
import { Sparkles, Download } from "lucide-react";
import { useProjectStore, type Section } from "@/store/useProjectStore";
import { useCockpitInput } from "@/components/shared/useCockpitInput";
import { Badge, Button, Card, PanelHeader, Select } from "@/components/ui";
import { copyToClipboard, downloadTextFile, makeFilename } from "@/lib/export";
import { exportStageReadinessBlockers } from "@/lib/rules";
import { analyzeImpact, exportImpactAnalysisMarkdown } from "@/lib/impact";
import {
  COPILOT_DISCLAIMER,
  askCopilot,
  buildCopilotContext,
  exportCopilotAnswerMarkdown,
  exportNextHardwareActionsMarkdown,
  exportReadinessAnswerMarkdown,
  generateExpertReviewPrompt,
  generatePcbDesignerPrompt,
  type CopilotActionCard,
  type ProviderKind,
} from "@/lib/copilot2";
import { CopilotChat, type ChatMessage } from "./CopilotChat";
import { CopilotGroundingPanel } from "./CopilotGroundingPanel";
import { CopilotSuggestedQuestions } from "./CopilotSuggestedQuestions";

export function CopilotPage() {
  const input = useCockpitInput();
  const ruleSuppressions = useProjectStore((s) => s.ruleSuppressions);
  const setSection = useProjectStore((s) => s.setSection);

  const [provider, setProvider] = useState<ProviderKind>("rule_based");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [statusMsg, setStatusMsg] = useState("");

  const ctx = useMemo(() => buildCopilotContext(input, "expert_review", ruleSuppressions), [input, ruleSuppressions]);
  const lastAnswer = messages.length ? messages[messages.length - 1].answer : null;

  const ask = (text: string) => {
    askCopilot(text, ctx, { provider }).then(({ question, answer }) => {
      setMessages((prev) => [...prev, { question, answer }]);
    });
  };

  const download = (base: string, ext: string, content: string, mime: string) => {
    downloadTextFile(makeFilename(input.project, base, ext), content, mime);
    setStatusMsg(`Downloaded ${base}.${ext}`);
  };

  const runAction = (card: CopilotActionCard) => {
    switch (card.type) {
      case "create_expert_prompt":
        copyToClipboard(generateExpertReviewPrompt(ctx)); setStatusMsg("Expert-review prompt copied to clipboard."); return;
      case "generate_pcb_prompt":
        copyToClipboard(generatePcbDesignerPrompt(ctx)); setStatusMsg("PCB designer prompt copied to clipboard."); return;
      case "export_blocker_report":
        download("stage_readiness_blockers", "md", exportStageReadinessBlockers(ctx.ruleResults), "text/markdown"); return;
      case "generate_impact_report": {
        const scn = ctx.predefinedScenarios.find((s) => s.id === card.payload.scenarioId);
        if (scn) { const r = analyzeImpact(scn, ctx.impactCtx); download(`impact_analysis_${scn.id}`, "md", exportImpactAnalysisMarkdown(scn, r), "text/markdown"); }
        else setSection("impact");
        return;
      }
      case "create_change_request":
      case "suppress_rule":
      case "mark_deferred":
        if (card.section) { setSection(card.section as Section); setStatusMsg(`Complete this action in the ${card.section} module (confirmation required there).`); }
        return;
      default:
        if (card.section) setSection(card.section as Section);
    }
  };

  const exportAnswer = (m: ChatMessage) => download(`copilot_answer_${new Date().toISOString().slice(0, 10)}`, "md", exportCopilotAnswerMarkdown(m.answer, m.question.text), "text/markdown");

  return (
    <div className="space-y-4">
      <PanelHeader
        title="Engineering Copilot"
        description="A grounded, hardware-only assistant. Answers come from your project data, the Knowledge Graph, Design Rules, Impact Analysis and the Execution Cockpit."
        actions={
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500">Provider</span>
            <div className="w-52"><Select value={provider} onChange={(v) => setProvider(v as ProviderKind)} options={[{ value: "rule_based", label: "Rule-based (local)" }, { value: "mock_llm", label: "Mock LLM (offline)" }, { value: "future_openai", label: "OpenAI-compatible (not configured)" }]} /></div>
          </div>
        }
      />

      <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
        <Sparkles size={14} className="mt-0.5 shrink-0" />
        <span>{COPILOT_DISCLAIMER}</span>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <Card className="flex h-[600px] flex-col p-3">
          <div className="flex-1 overflow-hidden">
            <CopilotChat messages={messages} onAsk={ask} onRunAction={runAction} onExport={exportAnswer} />
          </div>
          <div className="mt-2 border-t border-greenhouse-50 pt-2">
            <CopilotSuggestedQuestions onAsk={ask} />
          </div>
        </Card>

        <div className="space-y-4">
          <CopilotGroundingPanel answer={lastAnswer} />
          <Card className="p-3">
            <div className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-slate-700"><Download size={15} className="text-greenhouse-600" /> Exports</div>
            <div className="flex flex-col gap-1.5">
              <Button onClick={() => download("next_hardware_actions", "md", exportNextHardwareActionsMarkdown(ctx), "text/markdown")}>next_hardware_actions.md</Button>
              <Button onClick={() => download("pcb_readiness_answer", "md", exportReadinessAnswerMarkdown(ctx, "pcb"), "text/markdown")}>pcb_readiness_answer.md</Button>
              <Button onClick={() => download("expert_review_readiness_answer", "md", exportReadinessAnswerMarkdown(ctx, "expert"), "text/markdown")}>expert_review_readiness_answer.md</Button>
              <Button onClick={() => download("generated_expert_review_prompt", "txt", generateExpertReviewPrompt(ctx), "text/plain")}>generated_expert_review_prompt.txt</Button>
              <Button onClick={() => download("generated_pcb_designer_prompt", "txt", generatePcbDesignerPrompt(ctx), "text/plain")}>generated_pcb_designer_prompt.txt</Button>
            </div>
            {statusMsg && <p className="mt-2 text-[11px] text-greenhouse-700">{statusMsg}</p>}
          </Card>
          <Card className="p-3">
            <div className="text-[11px] text-slate-400">Grounded in {ctx.graph.nodes.length} graph nodes, {ctx.ruleResults.length} rule results and {ctx.cockpit.categories.length} readiness categories. <Badge tone="slate">hardware-only</Badge></div>
          </Card>
        </div>
      </div>
    </div>
  );
}
