import { useState } from "react";
import { Zap, Check, FlaskConical, Lightbulb, ShieldQuestion, ArrowRight } from "lucide-react";
import { useProjectStore } from "@/store/useProjectStore";
import { Badge, Select } from "@/components/ui";
import { DECISION_STATUS_OPTIONS, DECISION_TONE, RISK_TONE } from "@/components/options";
import type { Decision } from "@/types/schema";

export function DecisionCard({ decision }: { decision: Decision }) {
  const project = useProjectStore((s) => s.project);
  const updateDecision = useProjectStore((s) => s.updateDecision);
  const applyDecisionRecommendation = useProjectStore((s) => s.applyDecisionRecommendation);
  const selectBlock = useProjectStore((s) => s.selectBlock);
  const setSection = useProjectStore((s) => s.setSection);
  const [applied, setApplied] = useState<string | null>(null);

  const blockName = (id: string) => project.blocks.find((b) => b.id === id)?.name ?? id;

  return (
    <div className="flex flex-col rounded-xl border border-greenhouse-100 bg-white p-4 shadow-card">
      <div className="mb-2 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-slate-700">{decision.title}</h3>
          <p className="text-[11px] uppercase tracking-wide text-slate-400">{decision.category}</p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          <Badge tone={DECISION_TONE[decision.status]}>{decision.status.replace(/_/g, " ")}</Badge>
          <Badge tone={RISK_TONE[decision.riskLevel]}>{decision.riskLevel} risk</Badge>
        </div>
      </div>

      <div className="mb-2 rounded-lg border border-greenhouse-100 bg-greenhouse-50/50 px-2.5 py-1.5">
        <span className="text-[11px] font-semibold uppercase tracking-wide text-greenhouse-700">Recommendation</span>
        <p className="text-sm font-medium text-slate-700">{decision.currentRecommendation}</p>
      </div>

      <div className="space-y-1.5 text-xs text-slate-600">
        <p className="flex items-start gap-1.5"><Lightbulb size={13} className="mt-0.5 shrink-0 text-amber-500" /><span><strong>Why it matters:</strong> {decision.whyItMatters}</span></p>
        {decision.evidenceNeeded && (
          <p className="flex items-start gap-1.5"><ShieldQuestion size={13} className="mt-0.5 shrink-0 text-sky-500" /><span><strong>Evidence needed:</strong> {decision.evidenceNeeded}</span></p>
        )}
        <p className="flex items-start gap-1.5"><FlaskConical size={13} className="mt-0.5 shrink-0 text-violet-500" /><span><strong>Smallest test:</strong> {decision.smallestTest}</span></p>
        <p className="flex items-start gap-1.5"><ArrowRight size={13} className="mt-0.5 shrink-0 text-greenhouse-500" /><span><strong>Unlocks:</strong> {decision.decisionUnlocked}</span></p>
      </div>

      {decision.relatedBlocks.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1">
          {decision.relatedBlocks.map((id) => (
            <button
              key={id}
              onClick={() => { selectBlock(id); setSection("canvas"); }}
              className="rounded-full border border-greenhouse-100 bg-greenhouse-50/50 px-2 py-0.5 text-[10px] text-greenhouse-700 hover:bg-greenhouse-100"
            >
              {blockName(id)}
            </button>
          ))}
        </div>
      )}

      <div className="mt-3 flex items-center gap-2">
        <Select
          value={decision.status}
          options={DECISION_STATUS_OPTIONS}
          onChange={(v) => updateDecision(decision.id, { status: v as never })}
          className="w-auto"
        />
        <button
          onClick={() => setApplied(applyDecisionRecommendation(decision.id))}
          className="inline-flex items-center gap-1.5 rounded-lg bg-greenhouse-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-greenhouse-700"
        >
          {applied ? <Check size={13} /> : <Zap size={13} />} Apply recommendation
        </button>
      </div>
      {applied && <p className="mt-1.5 text-[11px] text-greenhouse-600">{applied}</p>}
    </div>
  );
}
