import { useCallback, useEffect, useRef, useState } from "react";
import { Loader2, Play, RefreshCw, Ban } from "lucide-react";
import { Card, SectionCard, Field, Select, TextArea, Button, Badge, type Tone } from "@/components/ui";
import type {
  AgentRunResult,
  CloudAIRequest,
  CloudAgentType,
  CloudClient,
  CloudJob,
  CloudJobStatus,
  RagQueryResult,
} from "@/lib/cloud";

const STATUS_TONE: Record<CloudJobStatus, Tone> = {
  queued: "slate",
  running: "blue",
  succeeded: "green",
  failed: "red",
  cancelled: "amber",
};

const AGENT_OPTIONS: { value: CloudAgentType; label: string }[] = [
  { value: "rag_answer", label: "RAG query (grounded answer)" },
  { value: "design_review", label: "Design review agent" },
  { value: "component_research", label: "Component research agent" },
  { value: "datasheet_analysis", label: "Datasheet analysis agent" },
  { value: "expert_feedback_analysis", label: "Expert-feedback analysis agent" },
];

interface RunOutput {
  kind: "rag" | "agent";
  rag?: RagQueryResult;
  agent?: AgentRunResult;
}

/**
 * Submits hardware-intelligence jobs to the backend and polls their status.
 * Local-first: disabled entirely when cloud is off. All paid work runs on the
 * backend — this component only orchestrates and displays.
 */
export function CloudJobMonitor({
  client,
  enabled,
  projectId,
  revisionId,
  costWarning,
}: {
  client: CloudClient;
  enabled: boolean;
  projectId: string;
  revisionId: string;
  costWarning: boolean;
}) {
  const [agentType, setAgentType] = useState<CloudAgentType>("design_review");
  const [query, setQuery] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [output, setOutput] = useState<RunOutput | null>(null);
  const [job, setJob] = useState<CloudJob | null>(null);
  const [polling, setPolling] = useState(false);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const stopPolling = useCallback(() => {
    if (pollRef.current) {
      clearInterval(pollRef.current);
      pollRef.current = null;
    }
    setPolling(false);
  }, []);

  useEffect(() => () => stopPolling(), [stopPolling]);

  const pollJob = useCallback(
    async (jobId: string) => {
      const res = await client.getJob(jobId);
      if (res.ok) {
        setJob(res.value);
        if (res.value.status === "succeeded" || res.value.status === "failed" || res.value.status === "cancelled") {
          stopPolling();
        }
      } else {
        setError(res.error.message);
        stopPolling();
      }
    },
    [client, stopPolling],
  );

  const submit = useCallback(async () => {
    if (!enabled) return;
    if (costWarning) {
      const proceed = window.confirm(
        "This submits a paid AI job to your Azure OpenAI / Foundry deployment. Continue?",
      );
      if (!proceed) return;
    }
    setSubmitting(true);
    setError(null);
    setOutput(null);
    setJob(null);
    stopPolling();

    const req: CloudAIRequest = {
      projectId,
      revisionId,
      query: query.trim(),
      contextScope: "project",
      artifactIds: [],
      agentType,
      options: {},
    };

    let jobId: string | null = null;
    if (agentType === "rag_answer") {
      const res = await client.ragQuery(req);
      if (res.ok) {
        setOutput({ kind: "rag", rag: res.value });
        jobId = res.value.jobId;
      } else setError(res.error.message);
    } else {
      const call =
        agentType === "design_review"
          ? client.designReview(req)
          : agentType === "component_research"
            ? client.componentResearch(req)
            : agentType === "datasheet_analysis"
              ? client.datasheetAnalyze(req)
              : client.expertFeedbackAnalyze(req);
      const res = await call;
      if (res.ok) {
        setOutput({ kind: "agent", agent: res.value });
        jobId = res.value.jobId;
      } else setError(res.error.message);
    }
    setSubmitting(false);

    if (jobId) {
      setPolling(true);
      await pollJob(jobId);
      pollRef.current = setInterval(() => void pollJob(jobId!), 2500);
    }
  }, [agentType, client, costWarning, enabled, pollJob, projectId, query, revisionId, stopPolling]);

  if (!enabled) {
    return (
      <Card className="p-4">
        <p className="text-sm text-slate-500">
          Connect to the cloud to run hardware-intelligence jobs (design review, component research, datasheet analysis, RAG).
        </p>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <SectionCard title="Run a hardware-intelligence job" description="Grounded in your synced project artifacts. Results are review sketches, not manufacturing sign-off.">
        <div className="space-y-3">
          <Field label="Agent / task">
            <Select value={agentType} onChange={(v) => setAgentType(v as CloudAgentType)} options={AGENT_OPTIONS} />
          </Field>
          <Field label="Question / focus" hint="e.g. 'Review the soil ADC front-end for noise risk' or 'Find alternatives to the 3V3 regulator'.">
            <TextArea rows={3} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Describe what you want the agent to analyze…" />
          </Field>
          <div className="flex items-center gap-2">
            <Button variant="primary" onClick={submit} disabled={submitting || query.trim().length === 0}>
              {submitting ? <Loader2 size={14} className="animate-spin" /> : <Play size={14} />}
              {submitting ? "Submitting…" : "Run job"}
            </Button>
            {job && (
              <Button variant="ghost" onClick={() => void pollJob(job.id)} disabled={polling}>
                <RefreshCw size={14} className={polling ? "animate-spin" : ""} />
                Refresh
              </Button>
            )}
            {polling && (
              <Button variant="ghost" onClick={stopPolling}>
                <Ban size={14} />
                Stop polling
              </Button>
            )}
          </div>
          {costWarning && (
            <p className="text-[11px] text-amber-700">Cost warning is on — you will be asked to confirm before each paid job.</p>
          )}
        </div>
      </SectionCard>

      {error && (
        <Card className="border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</Card>
      )}

      {job && (
        <SectionCard title="Job status" actions={<Badge tone={STATUS_TONE[job.status]}>{job.status}</Badge>}>
          <div className="space-y-2 text-xs text-slate-600">
            <div className="flex items-center gap-2">
              <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
                <div className="h-full rounded-full bg-greenhouse-500 transition-all" style={{ width: `${Math.min(100, Math.max(0, job.progress))}%` }} />
              </div>
              <span className="w-10 text-right tabular-nums">{Math.round(job.progress)}%</span>
            </div>
            <p className="text-[11px] text-slate-400">Job {job.id} · {job.jobType}</p>
            {job.error && <p className="text-red-600">{job.error}</p>}
          </div>
        </SectionCard>
      )}

      {output?.kind === "rag" && output.rag && (
        <SectionCard title="Answer" description={output.rag.usedFallback ? "Backend used a deterministic fallback (no live model)." : undefined}>
          <p className="whitespace-pre-wrap text-sm text-slate-700">{output.rag.answer}</p>
          {output.rag.citations.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {output.rag.citations.map((c, i) => (
                <Badge key={i} tone="blue">{c.filename}</Badge>
              ))}
            </div>
          )}
        </SectionCard>
      )}

      {output?.kind === "agent" && output.agent && (
        <SectionCard title={`${output.agent.agentType.replace(/_/g, " ")} result`}>
          <p className="whitespace-pre-wrap text-sm text-slate-700">{output.agent.summary}</p>
          {output.agent.findings.length > 0 && (
            <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-slate-700">
              {output.agent.findings.map((f, i) => (
                <li key={i}>{f}</li>
              ))}
            </ul>
          )}
          {output.agent.citations.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {output.agent.citations.map((c, i) => (
                <Badge key={i} tone="blue">{c.filename}</Badge>
              ))}
            </div>
          )}
        </SectionCard>
      )}
    </div>
  );
}
