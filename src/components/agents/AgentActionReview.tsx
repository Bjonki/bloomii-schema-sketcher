import { Check, X, ShieldCheck } from "lucide-react";
import { Card, Badge, Button, type Tone } from "@/components/ui";
import { ACTION_TYPE_LABELS, type ActionStatus, type Confidence, type ProposedAction } from "@/lib/agents";

const STATUS_TONE: Record<ActionStatus, Tone> = { proposed: "blue", approved: "green", rejected: "slate" };
const CONFIDENCE_TONE: Record<Confidence, Tone> = { low: "amber", medium: "blue", high: "green" };

/**
 * A single proposed action awaiting user decision. Approve converts it into a
 * local project object; reject records the decision. Agents never auto-apply.
 */
export function AgentActionReview({
  action,
  busy,
  onApprove,
  onReject,
}: {
  action: ProposedAction;
  busy: boolean;
  onApprove: (a: ProposedAction) => void;
  onReject: (a: ProposedAction) => void;
}) {
  const isNoAction = action.actionType === "no_action";
  const decided = action.status !== "proposed";

  return (
    <Card className="p-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="mb-1 flex flex-wrap items-center gap-1.5">
            <Badge tone="violet">{ACTION_TYPE_LABELS[action.actionType]}</Badge>
            {action.targetModule && <Badge tone="slate">{action.targetModule}</Badge>}
            <Badge tone={CONFIDENCE_TONE[action.confidence]}>{action.confidence}</Badge>
            <Badge tone={STATUS_TONE[action.status]}>{action.status}</Badge>
          </div>
          <p className="text-sm font-medium text-slate-800">{action.title}</p>
          {action.description && <p className="mt-0.5 text-xs text-slate-600">{action.description}</p>}
          {action.rationale && (
            <p className="mt-1 flex items-start gap-1 text-[11px] text-slate-500">
              <ShieldCheck size={12} className="mt-0.5 shrink-0 text-greenhouse-500" />
              {action.rationale}
            </p>
          )}
          {action.sourceCitations.length > 0 && (
            <div className="mt-1.5 flex flex-wrap gap-1">
              {action.sourceCitations.map((c, i) => (
                <Badge key={`${c.artifactId}-${i}`} tone="blue">{c.filename}</Badge>
              ))}
            </div>
          )}
        </div>
        {!isNoAction && (
          <div className="flex items-center gap-1.5">
            <Button variant="primary" onClick={() => onApprove(action)} disabled={busy || decided} title="Approve & create local record">
              <Check size={14} /> Approve
            </Button>
            <Button variant="ghost" onClick={() => onReject(action)} disabled={busy || decided}>
              <X size={14} /> Reject
            </Button>
          </div>
        )}
      </div>
    </Card>
  );
}
