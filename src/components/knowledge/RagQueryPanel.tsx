import { useState } from "react";
import { Loader2, Search, Sparkles } from "lucide-react";
import { SectionCard, Field, Select, TextArea, Button } from "@/components/ui";
import { RAG_PRESET_QUESTIONS, type AnswerStyle, type RagScope } from "@/lib/knowledge";

const SCOPE_OPTIONS: { value: RagScope; label: string }[] = [
  { value: "current_revision", label: "Current revision" },
  { value: "all_revisions", label: "All revisions" },
  { value: "datasheets_only", label: "Datasheets only" },
  { value: "internal_artifacts_only", label: "Internal artifacts only" },
  { value: "expert_feedback_only", label: "Expert feedback only" },
  { value: "fmea_tests_only", label: "FMEA & tests only" },
  { value: "components_only", label: "Components only" },
  { value: "manufacturing_only", label: "Manufacturing only" },
  { value: "custom", label: "Custom (no scope filter)" },
];

const STYLE_OPTIONS: { value: AnswerStyle; label: string }[] = [
  { value: "concise", label: "Concise" },
  { value: "engineering_review", label: "Engineering review" },
  { value: "risk_analysis", label: "Risk analysis" },
  { value: "action_plan", label: "Action plan" },
];

/** Query composer with hardware preset questions, scope and answer style. */
export function RagQueryPanel({
  enabled,
  loading,
  onSubmit,
}: {
  enabled: boolean;
  loading: boolean;
  onSubmit: (query: string, scope: RagScope, answerStyle: AnswerStyle) => void;
}) {
  const [query, setQuery] = useState("");
  const [scope, setScope] = useState<RagScope>("current_revision");
  const [style, setStyle] = useState<AnswerStyle>("engineering_review");

  const submit = () => {
    if (query.trim() && enabled) onSubmit(query.trim(), scope, style);
  };

  return (
    <SectionCard
      title="Ask the knowledge lake"
      description="Grounded, cited answers over your project artifacts and uploaded technical docs. Hardware questions only."
    >
      <div className="space-y-3">
        <div className="flex flex-wrap gap-1.5">
          {RAG_PRESET_QUESTIONS.map((q) => (
            <button
              key={q}
              onClick={() => setQuery(q)}
              className="inline-flex items-center gap-1 rounded-full border border-greenhouse-100 bg-white px-2.5 py-1 text-[11px] text-slate-600 transition-colors hover:bg-greenhouse-50"
            >
              <Sparkles size={11} className="text-greenhouse-500" />
              {q}
            </button>
          ))}
        </div>

        <Field label="Question">
          <TextArea
            rows={3}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="e.g. Which FMEA risks lack tests, and what evidence supports them?"
            onKeyDown={(e) => {
              if ((e.ctrlKey || e.metaKey) && e.key === "Enter") submit();
            }}
          />
        </Field>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Retrieval scope">
            <Select value={scope} onChange={(v) => setScope(v as RagScope)} options={SCOPE_OPTIONS} />
          </Field>
          <Field label="Answer style">
            <Select value={style} onChange={(v) => setStyle(v as AnswerStyle)} options={STYLE_OPTIONS} />
          </Field>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="primary" onClick={submit} disabled={!enabled || loading || query.trim().length === 0}>
            {loading ? <Loader2 size={14} className="animate-spin" /> : <Search size={14} />}
            {loading ? "Retrieving…" : "Ask (Ctrl+Enter)"}
          </Button>
          {!enabled && <span className="text-xs text-slate-400">Enable cloud in the Cloud settings to query.</span>}
        </div>
      </div>
    </SectionCard>
  );
}
