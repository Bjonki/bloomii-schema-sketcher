import { AlertOctagon, AlertTriangle, Lightbulb, HelpCircle, FileText, Wrench, Coins } from "lucide-react";
import { Card, SectionCard, Badge } from "@/components/ui";
import type { AgentRun, ProposedAction } from "@/lib/agents";
import { AgentActionReview } from "./AgentActionReview";
import { AiSourceBadge } from "@/components/common/AiSourceBadge";

function List({ items, icon: Icon, tone, title }: { items: string[]; icon: typeof AlertOctagon; tone: string; title: string }) {
  if (items.length === 0) return null;
  return (
    <div>
      <p className={`mb-1 flex items-center gap-1.5 text-xs font-semibold ${tone}`}>
        <Icon size={14} /> {title}
      </p>
      <ul className="list-disc space-y-0.5 pl-6 text-sm text-slate-700">
        {items.map((t, i) => <li key={i}>{t}</li>)}
      </ul>
    </div>
  );
}

/**
 * Full grounded agent result: narrative, blockers/warnings/suggestions,
 * unsupported assumptions, sources, tool calls, cost estimate, and the
 * proposed-action review list.
 */
export function AgentResultView({
  run,
  busyActionId,
  onApprove,
  onReject,
}: {
  run: AgentRun | null;
  busyActionId: string | null;
  onApprove: (a: ProposedAction) => void;
  onReject: (a: ProposedAction) => void;
}) {
  if (!run) {
    return (
      <Card className="p-4">
        <p className="text-sm text-slate-500">Run an agent to see grounded findings and proposed actions.</p>
      </Card>
    );
  }

  const c = run.costEstimate;

  return (
    <div className="space-y-4">
      <SectionCard
        title="Agent findings"
        actions={
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge tone={run.status === "needs_review" ? "amber" : "green"}>{run.status.replace("_", " ")}</Badge>
            <AiSourceBadge provenance={run.aiProvenance} />
          </div>
        }
      >
        <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-700">{run.output.summary || "(no summary)"}</p>
        <div className="mt-3 space-y-3">
          <List items={run.output.blockers} icon={AlertOctagon} tone="text-red-700" title="Blockers" />
          <List items={run.output.warnings} icon={AlertTriangle} tone="text-amber-700" title="Warnings" />
          <List items={run.output.suggestedChanges} icon={Lightbulb} tone="text-greenhouse-700" title="Suggested changes" />
          <List items={run.output.assumptions} icon={HelpCircle} tone="text-slate-500" title="Unsupported assumptions" />
        </div>
      </SectionCard>

      {run.retrievedSources.length > 0 && (
        <SectionCard title={`Grounded sources (${run.retrievedSources.length})`}>
          <ul className="space-y-1.5">
            {run.retrievedSources.map((s, i) => (
              <li key={`${s.artifactId}-${i}`} className="flex flex-wrap items-center gap-1.5 rounded-lg border border-greenhouse-100 bg-white px-2.5 py-1.5 text-xs">
                <span className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-greenhouse-100 text-[10px] font-semibold text-greenhouse-800">{i + 1}</span>
                <FileText size={13} className="text-slate-400" />
                <span className="font-medium text-slate-700">{s.filename}</span>
                <Badge tone="blue">{s.artifactType}</Badge>
                {s.sectionTitle && <span className="text-slate-500">§ {s.sectionTitle}</span>}
                {s.pageNumber != null && <span className="text-slate-400">p.{s.pageNumber}</span>}
                <span className="ml-auto text-slate-400">score {s.score.toFixed(3)}</span>
              </li>
            ))}
          </ul>
        </SectionCard>
      )}

      <SectionCard
        title={`Proposed actions (${run.proposedActions.length})`}
        description="Grounded proposals. Approve to create a local record; nothing is applied automatically."
      >
        <div className="space-y-2">
          {run.proposedActions.map((a) => (
            <AgentActionReview key={a.id} action={a} busy={busyActionId === a.id} onApprove={onApprove} onReject={onReject} />
          ))}
        </div>
      </SectionCard>

      <Card className="p-3">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500">
          <span className="flex items-center gap-1"><Coins size={12} /> Cost estimate</span>
          <span>model {c.model}</span>
          <span>~{c.promptTokensEstimate} prompt tok</span>
          <span>~{c.completionTokensEstimate} completion tok</span>
          <span>{c.retrievedChunks} chunks</span>
          <span className="flex items-center gap-1"><Wrench size={12} /> {run.toolCalls.length} tool calls</span>
        </div>
        <p className="mt-1 text-[11px] text-slate-400">{c.note}</p>
      </Card>
    </div>
  );
}
