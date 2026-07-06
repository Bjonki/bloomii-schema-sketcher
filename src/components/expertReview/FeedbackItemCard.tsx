import { Badge, type Tone } from "@/components/ui";
import {
  CATEGORY_LABEL,
  FEEDBACK_STATUS_LABEL,
  FEEDBACK_TYPE_LABEL,
  SEVERITY_LABEL,
  type ExpertFeedbackItem,
  type FeedbackSeverity,
} from "@/lib/expertReview";

export const SEVERITY_TONE: Record<FeedbackSeverity, Tone> = {
  info: "slate",
  suggestion: "blue",
  warning: "amber",
  major: "orange",
  critical: "red",
};

export function FeedbackItemCard({
  item,
  actionCount,
  onOpen,
  compact = false,
}: {
  item: ExpertFeedbackItem;
  actionCount: number;
  onOpen: () => void;
  compact?: boolean;
}) {
  return (
    <button
      onClick={onOpen}
      className={`w-full rounded-lg border border-greenhouse-100 bg-white p-2.5 text-left shadow-sm transition-colors hover:bg-greenhouse-50 ${item.severity === "critical" ? "border-l-4 border-l-red-500" : item.severity === "major" ? "border-l-4 border-l-orange-400" : ""}`}
    >
      <div className="flex items-start justify-between gap-2">
        <span className="font-mono text-[10px] text-slate-400">{item.feedbackCode}</span>
        <Badge tone={SEVERITY_TONE[item.severity]}>{SEVERITY_LABEL[item.severity]}</Badge>
      </div>
      <div className="mt-0.5 text-sm font-medium leading-snug text-slate-800">{item.title}</div>
      {!compact && <p className="mt-0.5 line-clamp-2 text-xs text-slate-500">{item.summary}</p>}
      <div className="mt-1.5 flex flex-wrap items-center gap-1 text-[10px]">
        <span className="rounded-full bg-slate-50 px-1.5 py-0.5 text-slate-500">{CATEGORY_LABEL[item.category]}</span>
        <span className="rounded-full bg-slate-50 px-1.5 py-0.5 text-slate-500">{FEEDBACK_TYPE_LABEL[item.feedbackType]}</span>
        {actionCount > 0 && <span className="rounded-full bg-greenhouse-50 px-1.5 py-0.5 text-greenhouse-700">{actionCount} action{actionCount === 1 ? "" : "s"}</span>}
        {!compact && <span className="rounded-full bg-slate-50 px-1.5 py-0.5 text-slate-500">{FEEDBACK_STATUS_LABEL[item.status]}</span>}
      </div>
      {!compact && (item.relatedBlockIds.length > 0 || item.relatedRequirementIds.length > 0) && (
        <div className="mt-1 truncate text-[10px] text-slate-400">
          Links: {[...item.relatedBlockIds, ...item.relatedRequirementIds].slice(0, 4).join(", ")}
          {item.relatedBlockIds.length + item.relatedRequirementIds.length > 4 ? "…" : ""}
        </div>
      )}
    </button>
  );
}
