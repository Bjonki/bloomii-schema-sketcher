import { useState } from "react";
import { Loader2, Play, Zap } from "lucide-react";
import { SectionCard, Field, Select, TextArea, Button } from "@/components/ui";
import {
  AGENT_OPTIONS,
  GROUNDING_SCOPE_OPTIONS,
  QUICK_RUNS,
  type AgentType,
  type GroundingScope,
} from "@/lib/agents";

/** Compose and launch an agent run, or trigger a preset quick run. */
export function AgentRunPanel({
  enabled,
  loading,
  onRun,
}: {
  enabled: boolean;
  loading: boolean;
  onRun: (agentType: AgentType, scope: GroundingScope, input: string, pastedFeedback?: string) => void;
}) {
  const [agentType, setAgentType] = useState<AgentType>("hardware_design_reviewer");
  const [scope, setScope] = useState<GroundingScope>("current_revision");
  const [input, setInput] = useState("");
  const [pasted, setPasted] = useState("");

  const submit = () => {
    if (enabled) onRun(agentType, scope, input.trim() || "Run the default review for this agent.", pasted.trim() || undefined);
  };

  return (
    <SectionCard
      title="Run a hardware agent"
      description="Grounded in project data + the knowledge lake. Agents propose changes — they never mutate your project. Hardware scope only."
    >
      <div className="space-y-3">
        <div>
          <p className="mb-1.5 flex items-center gap-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
            <Zap size={12} /> Quick runs
          </p>
          <div className="flex flex-wrap gap-1.5">
            {QUICK_RUNS.map((q) => (
              <button
                key={q.label}
                onClick={() => {
                  setAgentType(q.agentType);
                  setScope(q.scope);
                  setInput(q.input);
                  if (enabled) onRun(q.agentType, q.scope, q.input);
                }}
                disabled={!enabled || loading}
                className="inline-flex items-center gap-1 rounded-full border border-greenhouse-100 bg-white px-2.5 py-1 text-[11px] text-slate-600 transition-colors hover:bg-greenhouse-50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {q.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Agent">
            <Select value={agentType} onChange={(v) => setAgentType(v as AgentType)} options={AGENT_OPTIONS} />
          </Field>
          <Field label="Grounding scope">
            <Select value={scope} onChange={(v) => setScope(v as GroundingScope)} options={GROUNDING_SCOPE_OPTIONS} />
          </Field>
        </div>

        <Field label="Task">
          <TextArea rows={3} value={input} onChange={(e) => setInput(e.target.value)} placeholder="Describe what you want the agent to review or analyze…" />
        </Field>

        {agentType === "expert_feedback_triage" && (
          <Field label="Paste expert feedback (optional)" hint="Pasted text is triaged into an action-register proposal.">
            <TextArea rows={4} value={pasted} onChange={(e) => setPasted(e.target.value)} placeholder="Paste reviewer notes here…" />
          </Field>
        )}

        <div className="flex items-center gap-2">
          <Button variant="primary" onClick={submit} disabled={!enabled || loading}>
            {loading ? <Loader2 size={14} className="animate-spin" /> : <Play size={14} />}
            {loading ? "Running…" : "Run agent"}
          </Button>
          {!enabled && <span className="text-xs text-slate-400">Enable cloud in the Cloud settings to run agents.</span>}
        </div>
      </div>
    </SectionCard>
  );
}
