import { History } from "lucide-react";
import { SectionCard, Badge, type Tone } from "@/components/ui";
import { AGENT_LABELS, type AgentRun, type AgentStatus } from "@/lib/agents";
import { AiSourceBadge } from "@/components/common/AiSourceBadge";

const STATUS_TONE: Record<AgentStatus, Tone> = {
  queued: "slate",
  running: "blue",
  succeeded: "green",
  failed: "red",
  needs_review: "amber",
};

function timeLabel(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

/**
 * RecentActivityList — the live-agent runs performed on Agent Home this session,
 * each with its provenance badge.
 */
export function RecentActivityList({ runs }: { runs: AgentRun[] }) {
  return (
    <SectionCard title="Recent activity" description="Live agent runs from this session.">
      {runs.length === 0 ? (
        <p className="inline-flex items-center gap-1.5 text-xs text-slate-500">
          <History size={13} /> No agent activity yet this session.
        </p>
      ) : (
        <ul className="space-y-2">
          {runs.map((run) => (
            <li key={run.id} className="rounded-lg border border-slate-100 bg-white p-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <span className="text-sm font-semibold text-slate-700">{AGENT_LABELS[run.agentType] ?? run.agentType}</span>
                  <span className="ml-2 text-[11px] text-slate-400">{timeLabel(run.createdAt)}</span>
                </div>
                <Badge tone={STATUS_TONE[run.status] ?? "slate"}>{run.status.replace("_", " ")}</Badge>
              </div>
              {run.input && <p className="mt-1 line-clamp-2 text-[11px] text-slate-500">{run.input}</p>}
              <div className="mt-1.5">
                <AiSourceBadge provenance={run.aiProvenance} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </SectionCard>
  );
}
