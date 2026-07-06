import { ArrowRightCircle } from "lucide-react";
import type { NextAction } from "@/lib/readiness/readinessTypes";
import { Badge, Card, type Tone } from "@/components/ui";

const PRIORITY_TONE: Record<NextAction["priority"], Tone> = { high: "red", medium: "amber", low: "slate" };

/** Recommended next actions (3–7). */
export function NextActionList({ actions, embedded = false }: { actions: NextAction[]; embedded?: boolean }) {
  const body = (
    <div>
      <h3 className="mb-2 text-sm font-semibold text-slate-700">Recommended next actions</h3>
      {actions.length === 0 ? (
        <p className="text-xs text-slate-400">No actions — everything in the review cluster looks clear.</p>
      ) : (
        <ol className="space-y-1.5">
          {actions.map((a) => (
            <li key={a.id} className="flex items-start gap-2">
              <ArrowRightCircle size={15} className="mt-0.5 shrink-0 text-greenhouse-600" />
              <div className="min-w-0">
                <span className="text-sm text-slate-700">{a.text}</span>
                <span className="ml-2 align-middle"><Badge tone={PRIORITY_TONE[a.priority]}>{a.priority}</Badge></span>
              </div>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
  if (embedded) return body;
  return <Card className="p-4">{body}</Card>;
}
