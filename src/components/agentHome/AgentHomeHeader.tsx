import { Cloud, CloudOff, Database, CircuitBoard, Loader2, ShieldOff } from "lucide-react";
import { Card, Badge, Button, type Tone } from "@/components/ui";
import { AiSourceBadge } from "@/components/common/AiSourceBadge";
import type { AiProvenance } from "@/lib/cloud";
import { type ProjectPulse, type AgentAvailability, READINESS_TONE } from "@/lib/agentHome/pulse";

export interface StatusChip {
  label: string;
  tone: Tone;
}

/**
 * AgentHomeHeader — project/revision/stage identity, readiness, and the live
 * backbone status chips (AI / backend / knowledge). Shows a sync affordance when
 * the project is not yet synced, and an honest notice when cloud is off.
 */
export function AgentHomeHeader({
  pulse,
  availability,
  aiChip,
  aiProvenance,
  backendChip,
  knowledgeChip,
  syncing,
  onSync,
}: {
  pulse: ProjectPulse;
  availability: AgentAvailability;
  aiChip: StatusChip;
  aiProvenance: AiProvenance | null;
  backendChip: StatusChip;
  knowledgeChip: StatusChip;
  syncing: boolean;
  onSync: () => void;
}) {
  return (
    <Card className="p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-[11px] font-medium uppercase tracking-wide text-slate-400">
            {pulse.revisionLabel} · {pulse.revisionCode} · stage: {pulse.stageLabel}
          </div>
          <h2 className="mt-0.5 truncate text-lg font-bold text-greenhouse-800">{pulse.projectName}</h2>
          <div className="mt-1 flex items-center gap-2">
            <Badge tone={READINESS_TONE[pulse.readinessStatus]}>
              {pulse.readinessLabel} · {pulse.readinessScore}%
            </Badge>
            <span className="inline-flex items-center gap-1 text-[11px] text-amber-700">
              <ShieldOff size={11} /> Not manufacturing-ready
            </span>
          </div>
        </div>

        <div className="flex flex-col items-end gap-1.5">
          <div className="flex flex-wrap items-center justify-end gap-1.5">
            <Badge tone={aiChip.tone}>
              {aiChip.tone === "green" ? <Cloud size={11} /> : <CloudOff size={11} />} {aiChip.label}
            </Badge>
            <Badge tone={backendChip.tone}>
              <CircuitBoard size={11} /> {backendChip.label}
            </Badge>
            <Badge tone={knowledgeChip.tone}>
              <Database size={11} /> {knowledgeChip.label}
            </Badge>
          </div>
          {aiProvenance && <AiSourceBadge provenance={aiProvenance} />}
        </div>
      </div>

      {availability === "needs_sync" && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-xs text-sky-800">
          <span>Sync this project to the cloud to activate the live Hardware AI Agent.</span>
          <Button variant="primary" onClick={onSync} disabled={syncing} title="Sync project to the cloud backend">
            {syncing ? <Loader2 size={13} className="animate-spin" /> : <Cloud size={13} />}
            {syncing ? "Syncing…" : "Sync to activate"}
          </Button>
        </div>
      )}

      {availability === "cloud_off" && (
        <div className="mt-3 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
          <CloudOff size={14} className="mt-0.5 shrink-0" />
          <span>
            Cloud is off, so the live Hardware AI Agent is unavailable. Enable cloud in <strong>Cloud</strong> settings to use
            it. The local Copilot remains available and is clearly labeled as local (no live model).
          </span>
        </div>
      )}
    </Card>
  );
}
