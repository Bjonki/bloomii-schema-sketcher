import { useState } from "react";
import { Loader2, Play } from "lucide-react";
import { Card, SectionCard, Field, TextArea, Button } from "@/components/ui";
import type { ReasoningResult } from "@/lib/aiReasoning";
import { ReasoningResultBody } from "./RuleExplanationPanel";

/** Impact Narrative Generator: turn an impact analysis into an engineering summary. */
export function ImpactNarrativePanel({
  result,
  loading,
  onRun,
}: {
  result: ReasoningResult | null;
  loading: boolean;
  onRun: (changeDescription: string) => void;
}) {
  const [change, setChange] = useState("");
  return (
    <div className="space-y-4">
      <SectionCard title="Summarize impact" description="Describe a proposed change (or paste an impact-analysis result). Get an executive summary, affected modules, risks and a revision-change draft.">
        <div className="space-y-3">
          <Field label="Proposed change">
            <TextArea rows={3} value={change} onChange={(e) => setChange(e.target.value)} placeholder="e.g. Move the soil ADC to GPIO34 and add analog protection." />
          </Field>
          <Button variant="primary" onClick={() => onRun(change.trim())} disabled={loading || change.trim().length === 0}>
            {loading ? <Loader2 size={14} className="animate-spin" /> : <Play size={14} />} Summarize
          </Button>
        </div>
      </SectionCard>
      {result && <Card className="p-4"><ReasoningResultBody result={result} /></Card>}
    </div>
  );
}
