import { ShieldAlert, ArrowRight, MessageSquareText } from "lucide-react";
import { SectionCard, Badge, Button } from "@/components/ui";
import {
  type ProjectPulse,
  type PulseBlocker,
  type PulseAction,
  BLOCKER_SEVERITY_TONE,
  ACTION_PRIORITY_TONE,
} from "@/lib/agentHome/pulse";

/**
 * AgentPulseCards — top blockers + suggested next actions, derived from the
 * existing Execution Cockpit readiness aggregate.
 */
export function AgentPulseCards({
  pulse,
  onAskAboutBlocker,
  onOpenSection,
}: {
  pulse: ProjectPulse;
  onAskAboutBlocker: (blocker: PulseBlocker) => void;
  onOpenSection: (section: string) => void;
}) {
  return (
    <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
      <SectionCard
        title={`Top blockers (${pulse.blockerCount})`}
        description="Highest-impact issues from the readiness engine."
      >
        {pulse.topBlockers.length === 0 ? (
          <p className="text-xs text-greenhouse-600">No blockers detected for the current revision.</p>
        ) : (
          <ul className="space-y-2">
            {pulse.topBlockers.map((b) => (
              <li key={b.id} className="rounded-lg border border-slate-100 bg-slate-50/60 p-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <Badge tone={BLOCKER_SEVERITY_TONE[b.severity]}>
                        <ShieldAlert size={11} /> {b.severity}
                      </Badge>
                      <span className="truncate text-sm font-semibold text-slate-700">{b.title}</span>
                    </div>
                    <p className="mt-1 text-[11px] text-slate-500">{b.message}</p>
                  </div>
                  <Button variant="ghost" onClick={() => onAskAboutBlocker(b)} title="Ask the agent to explain this blocker">
                    <MessageSquareText size={12} /> Explain
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </SectionCard>

      <SectionCard title="Suggested next actions" description="Safe, stage-aware next steps.">
        {pulse.suggestedActions.length === 0 ? (
          <p className="text-xs text-slate-500">No suggested actions right now.</p>
        ) : (
          <ul className="space-y-2">
            {pulse.suggestedActions.map((a: PulseAction) => (
              <li key={a.id} className="rounded-lg border border-slate-100 bg-white p-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <Badge tone={ACTION_PRIORITY_TONE[a.priority]}>{a.priority}</Badge>
                      <span className="truncate text-sm font-semibold text-slate-700">{a.title}</span>
                    </div>
                    <p className="mt-1 text-[11px] text-slate-500">{a.whyItMatters}</p>
                  </div>
                  <Button variant="ghost" onClick={() => onOpenSection(a.section)} title="Open the related module">
                    Open <ArrowRight size={12} />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </SectionCard>
    </div>
  );
}
