import { useState } from "react";
import { ChevronDown, ChevronRight, ShieldAlert, Sparkles, ClipboardList, FlaskConical, MessageSquareText, Puzzle, Ruler, Activity } from "lucide-react";
import { Card, SectionCard, Badge, Button, type Tone } from "@/components/ui";
import { ARTIFACT_TYPE_LABELS, type Confidence, type KnowledgeActionKind, type RagAnswer } from "@/lib/knowledge";
import { SourceCitationView } from "./SourceCitationView";

const CONFIDENCE_TONE: Record<Confidence, Tone> = { low: "amber", medium: "blue", high: "green" };

const ACTIONS: { kind: KnowledgeActionKind; label: string; icon: typeof ShieldAlert }[] = [
  { kind: "add_risk", label: "Add risk", icon: ShieldAlert },
  { kind: "add_fmea", label: "Add FMEA item", icon: Activity },
  { kind: "add_test_case", label: "Add test case", icon: FlaskConical },
  { kind: "add_expert_feedback", label: "Add expert feedback", icon: MessageSquareText },
  { kind: "add_component_note", label: "Add component note", icon: Puzzle },
  { kind: "add_pcb_constraint", label: "Add PCB constraint", icon: Ruler },
];

/**
 * Shows a grounded RAG answer: text, citations, source chunks, confidence,
 * limitations, and "create action" buttons that turn findings into engineering
 * records (risk / FMEA / test / expert feedback / component note / PCB constraint).
 */
export function RetrievalResultsPanel({
  answer,
  onCreateAction,
}: {
  answer: RagAnswer | null;
  onCreateAction: (kind: KnowledgeActionKind, answer: RagAnswer) => void;
}) {
  const [showChunks, setShowChunks] = useState(false);

  if (!answer) {
    return (
      <Card className="p-4">
        <p className="text-sm text-slate-500">Ask a question to retrieve grounded answers from the knowledge lake.</p>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <SectionCard
        title="Answer"
        actions={
          <div className="flex items-center gap-1.5">
            <Badge tone={CONFIDENCE_TONE[answer.confidence]}>{answer.confidence} confidence</Badge>
            {answer.usedFallback && <Badge tone="slate">offline synthesis</Badge>}
          </div>
        }
      >
        <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-700">{answer.answer}</p>
      </SectionCard>

      <Card className="p-4">
        <SourceCitationView citations={answer.citations} />
      </Card>

      {answer.limitations.length > 0 && (
        <Card className="border-amber-200 bg-amber-50 p-3">
          <p className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-amber-800">
            <ShieldAlert size={14} /> Limitations
          </p>
          <ul className="list-disc space-y-0.5 pl-5 text-xs text-amber-800">
            {answer.limitations.map((l, i) => (
              <li key={i}>{l}</li>
            ))}
          </ul>
        </Card>
      )}

      {answer.suggestedNextActions.length > 0 && (
        <SectionCard title="Suggested next actions" description="Review the cited sources before acting.">
          <ul className="list-disc space-y-0.5 pl-5 text-sm text-slate-700">
            {answer.suggestedNextActions.map((a, i) => (
              <li key={i}>{a}</li>
            ))}
          </ul>
        </SectionCard>
      )}

      <SectionCard title="Create engineering record from this answer" description="Grounded in the citations above. Records are drafts for review.">
        <div className="flex flex-wrap gap-2">
          {ACTIONS.map(({ kind, label, icon: Icon }) => (
            <Button key={kind} variant="ghost" onClick={() => onCreateAction(kind, answer)} disabled={answer.citations.length === 0}>
              <Icon size={14} />
              {label}
            </Button>
          ))}
        </div>
        {answer.citations.length === 0 && (
          <p className="mt-2 text-[11px] text-amber-700">Records can only be created from source-backed answers.</p>
        )}
      </SectionCard>

      {answer.retrievedChunks.length > 0 && (
        <Card className="p-4">
          <button onClick={() => setShowChunks((v) => !v)} className="flex w-full items-center gap-1.5 text-sm font-semibold text-greenhouse-800">
            {showChunks ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
            <Sparkles size={14} className="text-greenhouse-500" />
            Source chunks ({answer.retrievedChunks.length})
          </button>
          {showChunks && (
            <ul className="mt-3 space-y-2">
              {answer.retrievedChunks.map((c, i) => (
                <li key={c.id} className="rounded-lg border border-greenhouse-100 bg-greenhouse-50/40 p-3">
                  <div className="mb-1 flex flex-wrap items-center gap-1.5 text-xs">
                    <span className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-greenhouse-100 text-[10px] font-semibold text-greenhouse-800">{i + 1}</span>
                    <span className="font-medium text-slate-700">{c.filename}</span>
                    <Badge tone="blue">{ARTIFACT_TYPE_LABELS[c.artifactType]}</Badge>
                    {c.sectionTitle && <span className="text-slate-500">§ {c.sectionTitle}</span>}
                    {c.pageNumber != null && <span className="text-slate-400">p.{c.pageNumber}</span>}
                    <span className="ml-auto inline-flex items-center gap-1 text-slate-400"><ClipboardList size={11} />score {c.score.toFixed(3)}</span>
                  </div>
                  <p className="whitespace-pre-wrap text-xs leading-relaxed text-slate-600">{c.text.slice(0, 600)}{c.text.length > 600 ? "…" : ""}</p>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}
    </div>
  );
}
