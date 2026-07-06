import { Check, X } from "lucide-react";
import { Card, SectionCard, Badge, Button } from "@/components/ui";
import { TARGET_MODULE_LABELS, type ApplyProposal } from "@/lib/datasheets";

/**
 * Reviews the apply proposals returned by the backend before they become local
 * project records. Nothing is applied without this explicit confirmation.
 */
export function ApplySpecReview({
  proposals,
  skippedUnverified,
  appliedIds,
  onConfirm,
  onClose,
}: {
  proposals: ApplyProposal[];
  skippedUnverified: string[];
  appliedIds: string[];
  onConfirm: (proposal: ApplyProposal) => void;
  onClose: () => void;
}) {
  return (
    <SectionCard
      title="Review before applying"
      description="Verified datasheet fields become local project records only after you confirm."
      actions={<Button variant="ghost" onClick={onClose}><X size={14} /> Close</Button>}
    >
      {skippedUnverified.length > 0 && (
        <Card className="mb-3 border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-800">
          {skippedUnverified.length} field(s) were skipped because they are not verified. Verify them first to apply.
        </Card>
      )}
      {proposals.length === 0 ? (
        <p className="text-sm text-slate-500">No applicable verified fields for this target.</p>
      ) : (
        <div className="space-y-2">
          {proposals.map((p) => {
            const applied = appliedIds.includes(p.id);
            return (
              <Card key={p.id} className="p-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="mb-1 flex flex-wrap items-center gap-1.5">
                      <Badge tone="violet">{TARGET_MODULE_LABELS[p.targetModule]}</Badge>
                      <Badge tone={p.confidence === "high" ? "green" : p.confidence === "medium" ? "blue" : "amber"}>{p.confidence}</Badge>
                    </div>
                    <p className="text-sm font-medium text-slate-800">{p.title}</p>
                    {p.description && <p className="mt-0.5 text-xs text-slate-600">{p.description}</p>}
                    {p.sourceCitations.length > 0 && (
                      <div className="mt-1 flex flex-wrap gap-1">
                        {p.sourceCitations.map((c, i) => (
                          <Badge key={i} tone="blue">{c.page != null ? `p.${c.page}` : "source"}</Badge>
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
      )}
    </SectionCard>
  );
}
