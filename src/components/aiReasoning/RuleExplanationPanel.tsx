import { useState } from "react";
import { Loader2, Play, FileText, ShieldQuestion } from "lucide-react";
import { Card, SectionCard, Field, Select, Badge, Button, type Tone } from "@/components/ui";
import type { ReasoningResult } from "@/lib/aiReasoning";

/** Shared renderer for a grounded reasoning result (sections + citations + assumptions). */
export function ReasoningResultBody({ result }: { result: ReasoningResult }) {
  return (
    <div className="space-y-3">
      {result.summary && <p className="text-sm leading-relaxed text-slate-700">{result.summary}</p>}

      {result.suppressionReasonable != null && (
        <Card className={`p-2.5 text-xs ${result.suppressionReasonable ? "border-amber-200 bg-amber-50 text-amber-800" : "border-red-200 bg-red-50 text-red-700"}`}>
          <span className="flex items-center gap-1.5"><ShieldQuestion size={13} /> Suppression {result.suppressionReasonable ? "may be reasonable with a documented rationale." : "is NOT reasonable — resolve before PCB (deterministic critical rule)."}</span>
        </Card>
      )}

      {result.sections.map((s, i) => (
        <div key={i} className="rounded-lg border border-greenhouse-100 bg-white p-3">
          <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-greenhouse-800">{s.title}</p>
          {s.body && <p className="text-sm text-slate-700">{s.body}</p>}
          {s.items.length > 0 && (
            <ul className="mt-1 list-disc space-y-0.5 pl-5 text-sm text-slate-700">
              {s.items.map((it, j) => <li key={j}>{it}</li>)}
            </ul>
          )}
        </div>
      ))}

      {result.sourceCitations.length > 0 && (
        <div>
          <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Evidence</p>
          <div className="flex flex-wrap gap-1.5">
            {result.sourceCitations.map((c, i) => (
              <Badge key={i} tone="blue"><FileText size={11} /> {c.filename || c.ref}{c.page != null ? ` p.${c.page}` : ""}</Badge>
            ))}
          </div>
        </div>
      )}

      {result.assumptions.length > 0 && (
        <Card className="border-amber-200 bg-amber-50 p-2.5">
          <p className="mb-0.5 text-xs font-semibold text-amber-800">Unsupported assumptions</p>
          <ul className="list-disc space-y-0.5 pl-5 text-xs text-amber-800">
            {result.assumptions.map((a, i) => <li key={i}>{a}</li>)}
          </ul>
        </Card>
      )}

      <p className="text-[11px] text-slate-400">{result.disclaimer}</p>
    </div>
  );
}

const SEV_TONE: Record<string, Tone> = { critical: "red", error: "orange", warning: "amber", info: "blue" };

/** Rule Failure Explainer: pick a failing rule and get a grounded explanation. */
export function RuleExplanationPanel({
  rules,
  result,
  loading,
  onExplain,
}: {
  rules: { id: string; severity: string; message: string }[];
  result: ReasoningResult | null;
  loading: boolean;
  onExplain: (rule: { id: string; severity: string; message: string }) => void;
}) {
  const [selectedId, setSelectedId] = useState(rules[0]?.id ?? "");
  const selected = rules.find((r) => r.id === selectedId) ?? rules[0];

  return (
    <div className="space-y-4">
      <SectionCard title="Explain a rule failure" description="Grounded, cited explanation of why a deterministic rule failed and whether suppression is reasonable.">
        {rules.length === 0 ? (
          <p className="text-sm text-greenhouse-700">No rule failures in the current design. Nothing to explain.</p>
        ) : (
          <div className="space-y-3">
            <Field label="Rule failure">
              <Select
                value={selectedId || rules[0].id}
                onChange={setSelectedId}
                options={rules.map((r) => ({ value: r.id, label: `[${r.severity}] ${r.message.slice(0, 70)}` }))}
              />
            </Field>
            {selected && (
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={SEV_TONE[selected.severity] ?? "slate"}>{selected.severity}</Badge>
                <Button variant="primary" onClick={() => onExplain(selected)} disabled={loading}>
                  {loading ? <Loader2 size={14} className="animate-spin" /> : <Play size={14} />} Explain
                </Button>
              </div>
            )}
          </div>
        )}
      </SectionCard>

      {result && <Card className="p-4"><ReasoningResultBody result={result} /></Card>}
    </div>
  );
}
