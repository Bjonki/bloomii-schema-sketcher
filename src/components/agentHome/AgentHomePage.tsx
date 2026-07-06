import { useCallback, useEffect, useMemo, useState } from "react";
import { Bot, ArrowRight, ShieldCheck, AlertTriangle } from "lucide-react";
import { PanelHeader, Card, SectionCard, Button, type Tone } from "@/components/ui";
import { useProjectStore, type Section } from "@/store/useProjectStore";
import { useIntelligence } from "@/components/shared/useIntelligence";
import { AiSourceBadge } from "@/components/common/AiSourceBadge";
import { CloudClient, type AiProvenance, type CloudStatus } from "@/lib/cloud";
import type { AgentRun, AgentType, GroundingScope } from "@/lib/agents";
import {
  buildProjectPulse,
  deriveAgentAvailability,
  type PulseBlocker,
  type QuickPrompt,
} from "@/lib/agentHome/pulse";
import { useLiveAgent } from "@/lib/agentHome/useLiveAgent";
import { AgentHomeHeader, type StatusChip } from "./AgentHomeHeader";
import { AgentPrimaryInput } from "./AgentPrimaryInput";
import { QuickPrompts } from "./QuickPrompts";
import { AgentPulseCards } from "./AgentPulseCards";
import { RecentActivityList } from "./RecentActivityList";

type AiLiveStatus = "checking" | "live" | "fallback" | "local" | "off" | "error";

function stateTone(state: string): Tone {
  switch (state) {
    case "ok":
      return "green";
    case "degraded":
      return "amber";
    case "error":
      return "red";
    default:
      return "slate";
  }
}

/**
 * AgentHomePage — R1 Agent Home MVP. Makes the live Hardware AI Agent the front
 * door: project pulse, live AI status, knowledge freshness, top blockers,
 * suggested actions, a prominent agent input, quick prompts and recent activity.
 * The agent only PROPOSES; nothing here mutates the project.
 */
export function AgentHomePage() {
  const project = useProjectStore((s) => s.project);
  const cloudConfig = useProjectStore((s) => s.cloudConfig);
  const setSection = useProjectStore((s) => s.setSection);
  const { state: intel } = useIntelligence();
  const cockpit = intel.readiness;

  const agent = useLiveAgent();
  const cloudClient = useMemo(() => new CloudClient({ config: cloudConfig }), [cloudConfig]);

  const pulse = useMemo(
    () =>
      buildProjectPulse({
        projectName: project.projectName,
        revision: project.revision,
        stageLabel: String(project.lifecycleStage),
        cockpit,
      }),
    [project.projectName, project.revision, project.lifecycleStage, cockpit],
  );

  const availability = deriveAgentAvailability(cloudConfig.enabled, cloudConfig.backendUrl, agent.cloudProjectId);

  const [aiStatus, setAiStatus] = useState<AiLiveStatus>("checking");
  const [aiProvenance, setAiProvenance] = useState<AiProvenance | null>(null);
  const [cloudStatus, setCloudStatus] = useState<CloudStatus | null>(null);
  const [statusLoading, setStatusLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);

  const [input, setInput] = useState("");
  const [answer, setAnswer] = useState<AgentRun | null>(null);
  const [answerError, setAnswerError] = useState<string | null>(null);

  // Live AI + backbone status (verify + cloud status), refreshed when cloud config changes.
  useEffect(() => {
    let cancelled = false;
    if (!agent.enabled) {
      setAiStatus("off");
      setAiProvenance(null);
      setCloudStatus(null);
      return;
    }
    setAiStatus("checking");
    setStatusLoading(true);
    void (async () => {
      const [verify, status] = await Promise.all([cloudClient.verifyAi(false), cloudClient.status()]);
      if (cancelled) return;
      if (verify.ok) {
        setAiProvenance(verify.value);
        setAiStatus(verify.value.liveModelCall ? "live" : verify.value.fallbackUsed ? "fallback" : "local");
      } else {
        setAiProvenance(null);
        setAiStatus("error");
      }
      setCloudStatus(status.ok ? status.value : null);
      setStatusLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [agent.enabled, cloudClient]);

  const aiChip: StatusChip = useMemo(() => {
    switch (aiStatus) {
      case "live":
        return { label: `Live AI · ${aiProvenance?.modelName ?? "model"}`, tone: "green" };
      case "fallback":
        return { label: "Fallback — not live AI", tone: "amber" };
      case "local":
        return { label: "Local — no model", tone: "slate" };
      case "off":
        return { label: "Cloud off", tone: "slate" };
      case "error":
        return { label: "AI status unknown", tone: "orange" };
      default:
        return { label: "Checking live AI…", tone: "slate" };
    }
  }, [aiStatus, aiProvenance]);

  const backendChip: StatusChip = useMemo(() => {
    if (!agent.enabled) return { label: "Cloud off", tone: "slate" };
    if (cloudStatus) return { label: `Backend: ${cloudStatus.backend}`, tone: stateTone(cloudStatus.backend) };
    return { label: statusLoading ? "Backend: checking…" : "Backend: unreachable", tone: statusLoading ? "slate" : "orange" };
  }, [agent.enabled, cloudStatus, statusLoading]);

  const knowledgeChip: StatusChip = useMemo(() => {
    if (!cloudStatus) return { label: "Knowledge: not verified yet", tone: "slate" };
    const search = cloudStatus.components.find((c) => c.key === "search");
    if (!search) return { label: "Knowledge: not verified yet", tone: "slate" };
    return { label: `Knowledge: ${search.state === "ok" ? "search online" : search.state}`, tone: stateTone(search.state) };
  }, [cloudStatus]);

  const cloudOff = availability === "cloud_off";

  const runPrompt = useCallback(
    async (text: string, agentType: AgentType, scope: GroundingScope) => {
      setAnswer(null);
      setAnswerError(null);
      const res = await agent.run(text, agentType, scope);
      if (res.ok && res.run) setAnswer(res.run);
      else setAnswerError(res.error ?? "The agent run did not complete.");
    },
    [agent],
  );

  const onSubmit = useCallback(() => {
    if (input.trim().length === 0) return;
    void runPrompt(input.trim(), "engineering_copilot_cloud", "current_revision");
  }, [input, runPrompt]);

  const onQuickPrompt = useCallback(
    (qp: QuickPrompt) => {
      setInput(qp.prompt);
      void runPrompt(qp.prompt, qp.agentType, qp.scope);
    },
    [runPrompt],
  );

  const onAskAboutBlocker = useCallback(
    (b: PulseBlocker) => {
      const text = `Explain this blocker and the safe fix: "${b.title}" — ${b.message}`;
      setInput(text);
      void runPrompt(text, "engineering_copilot_cloud", "current_revision");
    },
    [runPrompt],
  );

  const onSync = useCallback(async () => {
    setSyncing(true);
    await agent.ensureSynced();
    setSyncing(false);
  }, [agent]);

  return (
    <div className="space-y-4">
      <PanelHeader
        title="Agent Home"
        description="Tell Bloomii what you want to achieve, and the live Hardware AI Agent guides you to the next safe step — grounded, cited, and proposal-only."
        actions={
          <Button variant="ghost" onClick={() => setSection("cockpit")} title="Open the full Execution Cockpit">
            Execution Cockpit <ArrowRight size={13} />
          </Button>
        }
      />

      <AgentHomeHeader
        pulse={pulse}
        availability={availability}
        aiChip={aiChip}
        aiProvenance={aiProvenance}
        backendChip={backendChip}
        knowledgeChip={knowledgeChip}
        syncing={syncing}
        onSync={onSync}
      />

      <AgentPrimaryInput value={input} onChange={setInput} onSubmit={onSubmit} disabled={cloudOff} loading={agent.loading} />
      <QuickPrompts onSelect={onQuickPrompt} disabled={cloudOff || agent.loading} />

      {answerError && (
        <Card className="border-amber-200 p-3">
          <p className="inline-flex items-center gap-1.5 text-xs text-amber-800">
            <AlertTriangle size={13} /> {answerError}
          </p>
        </Card>
      )}

      {answer && (
        <SectionCard
          title="Agent answer"
          actions={<AiSourceBadge provenance={answer.aiProvenance} />}
          description="Proposal-only — review and approve in Hardware AI Agents before anything changes."
        >
          <p className="whitespace-pre-wrap text-sm text-slate-700">{answer.output.summary}</p>

          {answer.output.blockers.length > 0 && (
            <div className="mt-3">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-red-600">Blockers</div>
              <ul className="mt-1 space-y-0.5">
                {answer.output.blockers.slice(0, 5).map((b, i) => (
                  <li key={i} className="text-[12px] text-slate-600">• {b}</li>
                ))}
              </ul>
            </div>
          )}

          {answer.output.suggestedChanges.length > 0 && (
            <div className="mt-3">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-greenhouse-700">Suggested changes</div>
              <ul className="mt-1 space-y-0.5">
                {answer.output.suggestedChanges.slice(0, 5).map((c, i) => (
                  <li key={i} className="text-[12px] text-slate-600">• {c}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2">
            <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
              <ShieldCheck size={12} /> {answer.proposedActions.length} proposed action(s) · the agent never changes your project on its own.
            </span>
            <Button variant="ghost" onClick={() => setSection("agents")} title="Open Hardware AI Agents to review proposals">
              <Bot size={13} /> Review in Hardware AI Agents <ArrowRight size={12} />
            </Button>
          </div>
        </SectionCard>
      )}

      <AgentPulseCards pulse={pulse} onAskAboutBlocker={onAskAboutBlocker} onOpenSection={(s) => setSection(s as Section)} />

      <RecentActivityList runs={agent.history} />
    </div>
  );
}
