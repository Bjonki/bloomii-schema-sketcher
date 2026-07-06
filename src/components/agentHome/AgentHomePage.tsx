import { useCallback, useEffect, useMemo, useState } from "react";
import { Bot, ArrowRight, ShieldCheck, AlertTriangle, Sparkles, ListChecks, BookOpen } from "lucide-react";
import { PanelHeader, Card, SectionCard, Badge, Button, type Tone } from "@/components/ui";
import { useProjectStore, type Section } from "@/store/useProjectStore";
import { useIntelligence } from "@/components/shared/useIntelligence";
import { AiSourceBadge } from "@/components/common/AiSourceBadge";
import { CloudClient, type AiProvenance, type CloudStatus } from "@/lib/cloud";
import { AGENT_LABELS, INTENT_LABELS, type AskResponse } from "@/lib/agents";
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
  const [askResult, setAskResult] = useState<AskResponse | null>(null);
  const [askError, setAskError] = useState<string | null>(null);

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

  const submitAsk = useCallback(
    async (message: string) => {
      setAskResult(null);
      setAskError(null);
      const res = await agent.ask(message);
      if (res.ok && res.response) setAskResult(res.response);
      else setAskError(res.error ?? "The assistant could not answer.");
    },
    [agent],
  );

  const onSubmit = useCallback(() => {
    if (input.trim().length === 0) return;
    void submitAsk(input.trim());
  }, [input, submitAsk]);

  const onQuickPrompt = useCallback(
    (qp: QuickPrompt) => {
      setInput(qp.prompt);
      void submitAsk(qp.prompt);
    },
    [submitAsk],
  );

  const onAskAboutBlocker = useCallback(
    (b: PulseBlocker) => {
      const text = `Explain this blocker and the safe fix: "${b.title}" — ${b.message}`;
      setInput(text);
      void submitAsk(text);
    },
    [submitAsk],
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
        description="Ask Bloomii in plain language. It understands your intent, stays in hardware/greenhouse scope, routes to the right specialist, and answers grounded and proposal-only."
        actions={
          <>
            <Button variant="ghost" onClick={() => setSection("agents")} title="Open the Specialist Agent Runner (advanced)">
              <Bot size={13} /> Specialist Agent Runner
            </Button>
            <Button variant="ghost" onClick={() => setSection("cockpit")} title="Open the full Execution Cockpit">
              Execution Cockpit <ArrowRight size={13} />
            </Button>
          </>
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

      {askError && (
        <Card className="border-amber-200 p-3">
          <p className="inline-flex items-center gap-1.5 text-xs text-amber-800">
            <AlertTriangle size={13} /> {askError}
          </p>
        </Card>
      )}

      {askResult && (
        <SectionCard
          title={askResult.scopeGuarded ? "Bloomii — out of scope" : "Bloomii"}
          actions={<AiSourceBadge provenance={askResult.aiProvenance} />}
          description={
            askResult.scopeGuarded
              ? "Kept inside Bloomii hardware / greenhouse scope."
              : "Answer first — findings and proposals below. Proposal-only; nothing changes without your approval."
          }
        >
          {/* answerSummary — always most prominent, above findings */}
          <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-700">{askResult.answer}</p>

          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <Badge tone={askResult.scopeGuarded ? "amber" : "blue"}>
              <Sparkles size={11} /> {INTENT_LABELS[askResult.intent.intent] ?? askResult.intent.intent}
            </Badge>
            {askResult.intent.recommendedAgent && (
              <Badge tone="slate">
                <Bot size={11} /> {AGENT_LABELS[askResult.intent.recommendedAgent]}
              </Badge>
            )}
            {askResult.retrievalProvenance && (
              <Badge tone="slate">
                <BookOpen size={11} /> {askResult.retrievalProvenance.groundedSourcesCount} source(s)
              </Badge>
            )}
          </div>

          {askResult.findings.length > 0 && (
            <div className="mt-3">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-red-600">What I found</div>
              <ul className="mt-1 space-y-0.5">
                {askResult.findings.slice(0, 8).map((f, i) => (
                  <li key={i} className="text-[12px] text-slate-600">• {f}</li>
                ))}
              </ul>
            </div>
          )}

          {askResult.proposedActions.length > 0 && (
            <div className="mt-3">
              <div className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-greenhouse-700">
                <ListChecks size={12} /> Proposed actions ({askResult.proposedActions.length})
              </div>
              <ul className="mt-1 space-y-0.5">
                {askResult.proposedActions.slice(0, 6).map((a) => (
                  <li key={a.id} className="text-[12px] text-slate-600">• {a.title}</li>
                ))}
              </ul>
            </div>
          )}

          {askResult.suggestedNextPrompts.length > 0 && (
            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Try next</span>
              {askResult.suggestedNextPrompts.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => {
                    setInput(p);
                    void submitAsk(p);
                  }}
                  disabled={cloudOff || agent.loading}
                  className="rounded-full border border-greenhouse-100 bg-white px-2.5 py-1 text-[11px] font-medium text-greenhouse-700 transition-colors hover:bg-greenhouse-50 disabled:opacity-40"
                >
                  {p}
                </button>
              ))}
            </div>
          )}

          {!askResult.scopeGuarded && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2">
              <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                <ShieldCheck size={12} /> Bloomii never changes your project on its own — approve proposals in the Specialist Agent Runner.
              </span>
              <Button variant="ghost" onClick={() => setSection("agents")} title="Open the Specialist Agent Runner">
                <Bot size={13} /> Specialist Agent Runner <ArrowRight size={12} />
              </Button>
            </div>
          )}
        </SectionCard>
      )}

      <AgentPulseCards pulse={pulse} onAskAboutBlocker={onAskAboutBlocker} onOpenSection={(s) => setSection(s as Section)} />

      <RecentActivityList runs={agent.history} />
    </div>
  );
}
