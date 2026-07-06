import { CheckSquare, Square } from "lucide-react";
import { useProjectStore } from "@/store/useProjectStore";
import { Card } from "@/components/ui";

/**
 * Layout review checklist. Each must-priority constraint is a checkable item
 * that toggles the constraint status between open and accepted.
 */
export function PcbConstraintChecklist({ embedded = false }: { embedded?: boolean }) {
  const constraints = useProjectStore((s) => s.pcbConstraints);
  const update = useProjectStore((s) => s.updatePcbConstraint);

  const items = constraints.filter((c) => c.priority === "must");
  const done = items.filter((c) => c.status === "accepted").length;

  const body = (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-sm font-semibold text-slate-700">Layout review checklist</h3>
        <span className="text-xs text-slate-400">
          {done}/{items.length} accepted
        </span>
      </div>
      <ul className="space-y-1">
        {items.map((c) => {
          const checked = c.status === "accepted";
          return (
            <li key={c.id}>
              <button
                onClick={() => update(c.id, { status: checked ? "open" : "accepted" })}
                className="flex w-full items-start gap-2 rounded-lg px-2 py-1.5 text-left hover:bg-greenhouse-50"
              >
                {checked ? <CheckSquare size={16} className="mt-0.5 shrink-0 text-greenhouse-600" /> : <Square size={16} className="mt-0.5 shrink-0 text-slate-300" />}
                <span className="min-w-0">
                  <span className={`block text-sm ${checked ? "text-slate-400 line-through" : "text-slate-700"}`}>{c.title}</span>
                  <span className="block text-[11px] text-slate-400">{c.verificationMethod[0] ?? "reviewed"}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );

  if (embedded) return body;
  return <Card className="p-4">{body}</Card>;
}
