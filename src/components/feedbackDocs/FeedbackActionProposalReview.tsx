import { Check } from "lucide-react";
import { Card, SectionCard, Badge, Button, type Tone } from "@/components/ui";
import { ACTION_TYPE_LABELS, type Confidence, type FeedbackActionProposal } from "@/lib/feedbackDocs";

const CONFIDENCE_TONE: Record<Confidence, Tone> = { low: "amber", medium: "blue", high: "green" };

/**
 * Reviews proposed engineering actions derived from approved feedback. Each is
 * applied to the local project only after explicit confirmation.
 */
export function FeedbackActionProposalReview({
  proposals,
  appliedIds,
  onConfirm,
}: {
  proposals: FeedbackActionProposal[];
  appliedIds: string[];
  onConfirm: (p: FeedbackActionProposal) => void;
}) {
  if (proposals.length === 0) {
    return (
      <Card className="p-4">
        <p className="text-sm text-slate-500">Approve feedback segments and apply to generate action proposals.</p>
      </Card>
    );
  }
  return (
    <SectionCard title={`Proposed actions (${proposals.length})`} description="Grounded in the approved feedback. Confirm each to create a local project record.">
      <div className="space-y-2">
        {proposals.map((p) => {
          const applied = appliedIds.includes(p.id);
          return (
            <Card key={p.id} className="p-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="mb-1 flex flex-wrap items-center gap-1.5">
                    <Badge tone="violet">{ACTION_TYPE_LABELS[p.actionType]}</Badge>
                    {p.targetModule && <Badge tone="slate">{p.targetModule}</Badge>}
                    <Badge tone={CONFIDENCE_TONE[p.confidence]}>{p.confidence}</Badge>
                  </div>
                  <p className="text-sm font-medium text-slate-800">{p.title}</p>
                  {p.description && <p className="mt-0.5 text-xs text-slate-600">{p.description}</p>}
                  {p.sourceCitations.length > 0 && (
                    <div className="mt-1 flex flex-wrap gap-1">
                      {p.sourceCitations.map((c, i) => (
                        <Badge key={i} tone="blue">{c.location || (c.page != null ? `p.${c.page}` : "source")}</Badge>
                      ))}
                    </div>
                  )}
                </div>
                <Button variant="primary" onClick={() => onConfirm(p)} disabled={applied}>
                  <Check size={14} /> {applied ? "Applied" : "Apply"}
                </Button>
              </div>
            </Card>
          );
        })}
      </div>
    </SectionCard>
  );
}
