import { useState, type ReactNode } from "react";
import { Send, User, Bot, FileDown, Copy, AlertTriangle } from "lucide-react";
import { Badge, Button } from "@/components/ui";
import { CONFIDENCE_TONE, INTENT_LABEL, type CopilotActionCard as ActionCard, type CopilotAnswer, type CopilotQuestion } from "@/lib/copilot2";
import { CopilotActionCard } from "./CopilotActionCard";
import { AiSourceBadge, localRuleBasedProvenance } from "@/components/common/AiSourceBadge";

const LOCAL_PROVENANCE = localRuleBasedProvenance();

export interface ChatMessage {
  question: CopilotQuestion;
  answer: CopilotAnswer;
}

/** Minimal markdown: **bold**, "- " bullets, blank-line spacing. */
function renderAnswer(text: string): ReactNode {
  const lines = text.split("\n");
  const out: ReactNode[] = [];
  let list: ReactNode[] = [];
  const flush = () => { if (list.length) { out.push(<ul key={`u${out.length}`} className="my-1 space-y-0.5 pl-4">{list}</ul>); list = []; } };
  const inline = (s: string): ReactNode =>
    s.split(/(\*\*[^*]+\*\*)/g).map((part, i) => (part.startsWith("**") && part.endsWith("**") ? <strong key={i}>{part.slice(2, -2)}</strong> : <span key={i}>{part}</span>));
  lines.forEach((ln, i) => {
    if (ln.startsWith("- ")) { list.push(<li key={i} className="list-disc text-xs text-slate-600">{inline(ln.slice(2))}</li>); return; }
    flush();
    if (ln.trim() === "") { out.push(<div key={i} className="h-1.5" />); return; }
    out.push(<p key={i} className="text-xs text-slate-700">{inline(ln)}</p>);
  });
  flush();
  return out;
}

export function CopilotChat({
  messages,
  onAsk,
  onRunAction,
  onExport,
}: {
  messages: ChatMessage[];
  onAsk: (text: string) => void;
  onRunAction: (card: ActionCard) => void;
  onExport: (m: ChatMessage) => void;
}) {
  const [text, setText] = useState("");
  const submit = () => { if (text.trim()) { onAsk(text.trim()); setText(""); } };

  return (
    <div className="flex h-full flex-col">
      <div className="flex-1 space-y-4 overflow-y-auto pb-3">
        {messages.length === 0 && <p className="py-10 text-center text-sm text-slate-400">Ask a hardware question, or pick a suggested question below.</p>}
        {messages.map((m) => (
          <div key={m.answer.id} className="space-y-2">
            <div className="flex justify-end">
              <div className="flex max-w-[80%] items-start gap-2 rounded-2xl rounded-tr-sm bg-greenhouse-600 px-3 py-2 text-sm text-white">
                <span>{m.question.text}</span><User size={14} className="mt-0.5 shrink-0 opacity-80" />
              </div>
            </div>
            <div className="flex justify-start">
              <div className="max-w-[92%] rounded-2xl rounded-tl-sm border border-greenhouse-100 bg-white px-3 py-2.5">
                <div className="mb-1 flex items-center gap-1.5">
                  <Bot size={14} className="text-greenhouse-600" />
                  <Badge tone="slate">{INTENT_LABEL[m.answer.intent]}</Badge>
                  <Badge tone={CONFIDENCE_TONE[m.answer.confidence]}>{m.answer.confidence} confidence</Badge>
                  <AiSourceBadge provenance={LOCAL_PROVENANCE} />
                </div>
                <div>{renderAnswer(m.answer.answer)}</div>
                {m.answer.warnings.length > 0 && (
                  <div className="mt-2 space-y-1">
                    {m.answer.warnings.map((w, i) => <div key={i} className="flex items-start gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2 py-1 text-[11px] text-amber-800"><AlertTriangle size={12} className="mt-0.5 shrink-0" />{w}</div>)}
                  </div>
                )}
                {m.answer.actionCards.length > 0 && (
                  <div className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                    {m.answer.actionCards.map((c) => <CopilotActionCard key={c.id} card={c} onRun={onRunAction} />)}
                  </div>
                )}
                <div className="mt-2 flex gap-2 border-t border-greenhouse-50 pt-2">
                  <Button onClick={() => onExport(m)}><FileDown size={12} /> Export answer</Button>
                  <Button onClick={() => navigator.clipboard.writeText(m.answer.answer)}><Copy size={12} /> Copy</Button>
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="flex items-center gap-2 border-t border-greenhouse-100 pt-3">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") submit(); }}
          placeholder="Ask a hardware engineering question…"
          className="flex-1 rounded-lg border border-greenhouse-100 bg-white px-3 py-2 text-sm outline-none focus:border-greenhouse-400 focus:ring-2 focus:ring-greenhouse-100"
        />
        <Button variant="primary" onClick={submit} disabled={!text.trim()}><Send size={14} /> Ask</Button>
      </div>
    </div>
  );
}
