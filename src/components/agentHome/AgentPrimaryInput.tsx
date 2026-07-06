import { useState } from "react";
import { Send, Loader2 } from "lucide-react";
import { Card, Button } from "@/components/ui";

/**
 * AgentPrimaryInput — the prominent "tell Bloomii what you want to achieve" box.
 * Submits on Enter (Shift+Enter for a newline).
 */
export function AgentPrimaryInput({
  value,
  onChange,
  onSubmit,
  disabled = false,
  loading = false,
  placeholder = "Tell Bloomii what you want to achieve…",
}: {
  value: string;
  onChange: (v: string) => void;
  onSubmit: () => void;
  disabled?: boolean;
  loading?: boolean;
  placeholder?: string;
}) {
  const [focused, setFocused] = useState(false);
  const canSubmit = !disabled && !loading && value.trim().length > 0;

  return (
    <Card className={`p-3 transition-shadow ${focused ? "ring-2 ring-greenhouse-200" : ""}`}>
      <div className="flex items-end gap-2">
        <textarea
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              if (canSubmit) onSubmit();
            }
          }}
          rows={2}
          disabled={disabled}
          placeholder={placeholder}
          className="min-h-[52px] w-full resize-y rounded-lg border border-greenhouse-100 bg-white px-3 py-2 text-sm leading-relaxed text-slate-700 outline-none transition-colors focus:border-greenhouse-400 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-400"
        />
        <div className="shrink-0 pb-0.5">
          <Button variant="primary" onClick={onSubmit} disabled={!canSubmit} title="Ask the live Hardware AI Agent">
            {loading ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
            {loading ? "Thinking…" : "Ask Bloomii"}
          </Button>
        </div>
      </div>
      <p className="mt-1 px-1 text-[11px] text-slate-400">
        The live Hardware AI Agent proposes safe next steps — it never changes your project on its own.
      </p>
    </Card>
  );
}
