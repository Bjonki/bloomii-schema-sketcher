import { Sparkles } from "lucide-react";
import { SUGGESTED_QUESTIONS } from "@/lib/copilot2";

export function CopilotSuggestedQuestions({ onAsk }: { onAsk: (text: string) => void }) {
  return (
    <div>
      <div className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500"><Sparkles size={13} className="text-greenhouse-600" /> Suggested questions</div>
      <div className="flex flex-wrap gap-1.5">
        {SUGGESTED_QUESTIONS.map((q) => (
          <button key={q.text} onClick={() => onAsk(q.text)} className="rounded-full border border-greenhouse-100 bg-white px-2.5 py-1 text-xs text-greenhouse-700 transition-colors hover:bg-greenhouse-50">{q.text}</button>
        ))}
      </div>
    </div>
  );
}
