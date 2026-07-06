import { Sparkles } from "lucide-react";
import { QUICK_PROMPTS, type QuickPrompt } from "@/lib/agentHome/pulse";

/**
 * QuickPrompts — one-tap intents that run the live Hardware AI Agent.
 */
export function QuickPrompts({
  onSelect,
  disabled = false,
}: {
  onSelect: (prompt: QuickPrompt) => void;
  disabled?: boolean;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
        <Sparkles size={12} /> Quick prompts
      </span>
      {QUICK_PROMPTS.map((qp) => (
        <button
          key={qp.id}
          type="button"
          onClick={() => onSelect(qp)}
          disabled={disabled}
          className="rounded-full border border-greenhouse-100 bg-white px-3 py-1 text-xs font-medium text-greenhouse-700 transition-colors hover:bg-greenhouse-50 disabled:cursor-not-allowed disabled:opacity-40"
        >
          {qp.label}
        </button>
      ))}
    </div>
  );
}
