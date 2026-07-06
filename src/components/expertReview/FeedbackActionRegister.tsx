import { Play, Check } from "lucide-react";
import { Badge, Button, Th, type Tone } from "@/components/ui";
import {
  ACTION_PRIORITY_LABEL,
  ACTION_STATUS_LABEL,
  ACTION_TYPE_LABEL,
  DUE_STAGE_LABEL,
  type ActionPriority,
  type ExpertAction,
  type ExpertFeedbackItem,
} from "@/lib/expertReview";

const PRIORITY_TONE: Record<ActionPriority, Tone> = { low: "slate", medium: "blue", high: "amber", critical: "red" };

export function FeedbackActionRegister({
  actions,
  items,
  onApply,
  onOpenFeedback,
}: {
  actions: ExpertAction[];
  items: ExpertFeedbackItem[];
  onApply: (id: string) => void;
  onOpenFeedback: (feedbackItemId: string) => void;
}) {
  if (actions.length === 0) {
    return <p className="rounded-lg border border-greenhouse-100 bg-greenhouse-50 px-3 py-6 text-center text-sm text-slate-500">No actions yet. Import feedback to generate proposed actions.</p>;
  }
  const codeOf = (id: string) => items.find((i) => i.id === id)?.feedbackCode ?? "—";
  return (
    <div className="overflow-x-auto rounded-xl border border-greenhouse-100 bg-white">
      <table className="w-full min-w-[820px] border-collapse text-sm">
        <thead>
          <tr className="border-b border-greenhouse-100">
            <Th>Code</Th>
            <Th>Feedback</Th>
            <Th>Type</Th>
            <Th>Priority</Th>
            <Th>Due stage</Th>
            <Th>Status</Th>
            <Th>Change</Th>
            <Th>Apply</Th>
          </tr>
        </thead>
        <tbody>
          {actions.map((a) => (
            <tr key={a.id} className="border-b border-greenhouse-50 hover:bg-greenhouse-50">
              <td className="whitespace-nowrap py-2 pl-3 pr-3 font-mono text-[11px] text-slate-500">{a.actionCode}</td>
              <td className="py-2 pr-3">
                <button onClick={() => onOpenFeedback(a.feedbackItemId)} className="font-mono text-[11px] text-greenhouse-700 hover:underline">{codeOf(a.feedbackItemId)}</button>
              </td>
              <td className="whitespace-nowrap py-2 pr-3 text-xs text-slate-600">{ACTION_TYPE_LABEL[a.actionType]}</td>
              <td className="py-2 pr-3"><Badge tone={PRIORITY_TONE[a.priority]}>{ACTION_PRIORITY_LABEL[a.priority]}</Badge></td>
              <td className="whitespace-nowrap py-2 pr-3 text-xs text-slate-500">{DUE_STAGE_LABEL[a.dueStage]}</td>
              <td className="whitespace-nowrap py-2 pr-3 text-xs text-slate-500">{ACTION_STATUS_LABEL[a.status]}</td>
              <td className="whitespace-nowrap py-2 pr-3 font-mono text-[10px] text-slate-400">{a.linkedChangeId ? "linked" : "—"}</td>
              <td className="py-2 pr-3">
                {a.status === "done" ? (
                  <span className="flex items-center gap-1 text-[11px] text-greenhouse-600"><Check size={13} /> Done</span>
                ) : (
                  <Button onClick={() => onApply(a.id)}><Play size={12} /> Apply</Button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
