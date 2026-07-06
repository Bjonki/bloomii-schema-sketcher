import { Loader2, Play } from "lucide-react";
import { Card, SectionCard, Button } from "@/components/ui";
import type { ReasoningResult } from "@/lib/aiReasoning";
import { ReasoningResultBody } from "./RuleExplanationPanel";

/** FMEA Enricher: suggest missing failure modes, mitigations and linked tests. */
export function FmeaSuggestionPanel({
  result,
  loading,
  onRun,
}: {
  result: ReasoningResult | null;
  loading: boolean;
  onRun: () => void;
}) {
  return (
    <div className="space-y-4">
      <SectionCard title="Enrich the FMEA" description="Grounded suggestions for missing failure modes, mitigations, detection controls and linked tests. Proposals only — approve in the Suggestions Inbox.">
        <Button variant="primary" onClick={onRun} disabled={loading}>
          {loading ? <Loader2 size={14} className="animate-spin" /> : <Play size={14} />} Analyze FMEA
        </Button>
      </SectionCard>
      {result && <Card className="p-4"><ReasoningResultBody result={result} /></Card>}
    </div>
  );
}
