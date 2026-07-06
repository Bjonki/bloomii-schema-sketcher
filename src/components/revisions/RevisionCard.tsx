import { GitBranch, Ban, AlertOctagon } from "lucide-react";
import { Badge, Card, type Tone } from "@/components/ui";
import {
  REVISION_STATUS_LABEL,
  REVISION_TYPE_LABEL,
  type HardwareRevision,
  type RevisionStatus,
} from "@/lib/revisions";

export const REVISION_STATUS_TONE: Record<RevisionStatus, Tone> = {
  draft: "slate",
  in_review: "blue",
  approved_for_expert_review: "green",
  approved_for_pcb_quote: "green",
  manufactured: "violet",
  bringup_in_progress: "amber",
  greenhouse_testing: "amber",
  pilot_candidate: "green",
  deprecated: "slate",
  blocked: "red",
};

export function RevisionCard({
  revision,
  isCurrent,
  changeCount,
  onSelect,
}: {
  revision: HardwareRevision;
  isCurrent: boolean;
  changeCount: number;
  onSelect: () => void;
}) {
  const blocked = revision.status === "blocked";
  const deprecated = revision.status === "deprecated";
  return (
    <Card className={`p-3 ${isCurrent ? "ring-2 ring-greenhouse-400" : ""} ${blocked ? "border-red-200" : ""}`}>
      <button onClick={onSelect} className="w-full text-left">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 font-mono text-[11px] text-slate-400">
              <GitBranch size={12} /> {revision.revisionCode}
              {isCurrent && <span className="rounded bg-greenhouse-100 px-1 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-greenhouse-700">Current</span>}
            </div>
            <div className="truncate text-sm font-semibold text-slate-800" title={revision.name}>{revision.name}</div>
          </div>
          <Badge tone={REVISION_STATUS_TONE[revision.status]}>{REVISION_STATUS_LABEL[revision.status]}</Badge>
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
          <span className="rounded-full bg-slate-50 px-1.5 py-0.5">{REVISION_TYPE_LABEL[revision.revisionType]}</span>
          <span>{changeCount} change{changeCount === 1 ? "" : "s"}</span>
          {revision.snapshot ? <span className="text-greenhouse-600">snapshot ✓</span> : <span className="text-amber-600">no snapshot</span>}
          {blocked && <span className="flex items-center gap-0.5 text-red-600"><AlertOctagon size={11} /> Blocked</span>}
          {deprecated && <span className="flex items-center gap-0.5 text-slate-400"><Ban size={11} /> Deprecated</span>}
        </div>
        {revision.description && <p className="mt-1 line-clamp-2 text-xs text-slate-500">{revision.description}</p>}
      </button>
    </Card>
  );
}
