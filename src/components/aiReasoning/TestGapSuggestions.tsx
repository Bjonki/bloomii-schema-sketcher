import { Loader2, Play } from "lucide-react";
import { Card, SectionCard, Button } from "@/components/ui";
import type { ReasoningResult } from "@/lib/aiReasoning";
import { ReasoningResultBody } from "./RuleExplanationPanel";

/** Test Gap Analyzer: find missing/weak tests and propose test cases. */
export function TestGapSuggestions({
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
      <SectionCard title="Find missing tests" description="Analyzes FMEA top risks, requirements, the test plan and sensor-quality procedures for coverage gaps, and proposes test cases.">
        <Button variant="primary" onClick={onRun} disabled={loading}>
          {loading ? <Loader2 size={14} className="animate-spin" /> : <Play size={14} />} Analyze coverage
        </Button>
      </SectionCard>
      {result && <Card className="p-4"><ReasoningResultBody result={result} /></Card>}
    </div>
  );
}
