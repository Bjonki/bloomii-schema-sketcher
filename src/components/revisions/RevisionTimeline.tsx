import type { HardwareChange, HardwareRevision } from "@/lib/revisions";
import { RevisionCard } from "./RevisionCard";

export function RevisionTimeline({
  revisions,
  changes,
  currentRevisionId,
  onSelect,
}: {
  revisions: HardwareRevision[];
  changes: HardwareChange[];
  currentRevisionId: string;
  onSelect: (id: string) => void;
}) {
  return (
    <ol className="relative space-y-3 border-l-2 border-greenhouse-100 pl-5">
      {revisions.map((rev) => {
        const isCurrent = rev.id === currentRevisionId;
        const count = changes.filter((c) => c.revisionId === rev.id).length;
        return (
          <li key={rev.id} className="relative">
            <span
              className={`absolute -left-[26px] top-3 h-3 w-3 rounded-full border-2 border-white ${
                isCurrent ? "bg-greenhouse-500" : rev.status === "blocked" ? "bg-red-500" : rev.status === "deprecated" ? "bg-slate-300" : "bg-greenhouse-300"
              }`}
              aria-hidden
            />
            <RevisionCard revision={rev} isCurrent={isCurrent} changeCount={count} onSelect={() => onSelect(rev.id)} />
          </li>
        );
      })}
    </ol>
  );
}
