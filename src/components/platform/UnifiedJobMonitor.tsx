import { useCallback, useEffect, useMemo, useState } from "react";
import { RefreshCw, ChevronDown, ChevronRight, Ban, RotateCw, Activity } from "lucide-react";
import { Card, Badge, Button, Select } from "@/components/ui";
import type { McpClient } from "@/lib/mcp";
import {
  JOB_KIND_LABELS,
  JOB_STATUS_LABELS,
  JOB_STATUS_TONE,
  mcpInvocationToJob,
  type UnifiedJob,
  type UnifiedJobKind,
} from "@/lib/platform";

/**
 * Unified job monitor — one live view of cloud + MCP work.
 *
 * When the cloud is connected the primary live feed is the policy-gated MCP
 * invocation stream (queued / running / succeeded / blocked / pending approval).
 * Local-first mode shows an honest empty state. No fabricated progress.
 */
export function UnifiedJobMonitor({
  mcpClient,
  cloudEnabled,
  projectId,
}: {
  mcpClient: McpClient;
  cloudEnabled: boolean;
  projectId: string;
}) {
  const [jobs, setJobs] = useState<UnifiedJob[]>([]);
  const [loading, setLoading] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [kindFilter, setKindFilter] = useState<UnifiedJobKind | "all">("all");
  const [note, setNote] = useState("");

  const refresh = useCallback(async () => {
    if (!cloudEnabled) {
      setJobs([]);
      return;
    }
    setLoading(true);
    const res = await mcpClient.listInvocations(projectId);
    if (res.ok) {
      setJobs(res.value.map(mcpInvocationToJob).sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
    } else {
      setNote(res.error.message);
    }
    setLoading(false);
  }, [mcpClient, cloudEnabled, projectId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const cancel = useCallback(
    async (job: UnifiedJob) => {
      if (job.source !== "mcp") return;
      const res = await mcpClient.reject(job.id, "Cancelled from job monitor");
      if (res.ok) {
        setNote(`Rejected pending invocation ${job.title}.`);
        void refresh();
      }
    },
    [mcpClient, refresh],
  );

  const kinds = useMemo(() => {
    const present = Array.from(new Set(jobs.map((j) => j.kind)));
    return [{ value: "all", label: "All kinds" }, ...present.map((k) => ({ value: k, label: JOB_KIND_LABELS[k] }))];
  }, [jobs]);

  const shown = kindFilter === "all" ? jobs : jobs.filter((j) => j.kind === kindFilter);

  return (
    <Card className="p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-1.5 text-sm font-semibold text-slate-700">
          <Activity size={15} className="text-sky-600" /> Unified job monitor
        </h3>
        <div className="flex items-center gap-2">
          <Select value={kindFilter} onChange={(v) => setKindFilter(v as UnifiedJobKind | "all")} options={kinds} className="w-40" />
          <Button onClick={refresh} disabled={!cloudEnabled}>
            <RefreshCw size={13} className={loading ? "animate-spin" : ""} /> Refresh
          </Button>
        </div>
      </div>

      {!cloudEnabled ? (
        <p className="rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-xs text-sky-800">
          Local-first mode — no cloud or MCP jobs are running. Ingestion, embedding, agent runs, and MCP invocations appear here once the Azure backend is connected.
        </p>
      ) : shown.length === 0 ? (
        <p className="text-xs text-slate-500">No jobs yet. Agent runs and MCP tool invocations will appear here.</p>
      ) : (
        <ul className="space-y-2">
          {shown.map((job) => {
            const open = expanded === job.id;
            return (
              <li key={job.id} className="rounded-lg border border-greenhouse-100">
                <div className="flex items-center gap-2 px-3 py-2">
                  <button onClick={() => setExpanded(open ? null : job.id)} className="text-slate-400 hover:text-slate-600" aria-label="Toggle logs">
                    {open ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                  </button>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-sm font-medium text-slate-700">{job.title}</span>
                      <Badge tone="slate">{JOB_KIND_LABELS[job.kind]}</Badge>
                    </div>
                    <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div className="h-full bg-sky-400" style={{ width: `${job.progress}%` }} />
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-500">{job.detail}</p>
                  </div>
                  <Badge tone={JOB_STATUS_TONE[job.status]}>{JOB_STATUS_LABELS[job.status]}</Badge>
                  {job.canRetry && (
                    <Button onClick={refresh} title="Re-poll status">
                      <RotateCw size={13} /> Retry
                    </Button>
                  )}
                  {job.canCancel && (
                    <Button variant="danger" onClick={() => cancel(job)} title="Reject pending invocation">
                      <Ban size={13} /> Cancel
                    </Button>
                  )}
                </div>
                {open && (
                  <div className="border-t border-greenhouse-100 bg-slate-50 px-3 py-2">
                    {job.logs.length ? (
                      <ul className="space-y-0.5 font-mono text-[11px] text-slate-600">
                        {job.logs.map((l, i) => (
                          <li key={i}>{l}</li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-[11px] text-slate-400">No log detail.</p>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {note && <p className="mt-2 text-xs text-slate-500">{note}</p>}
    </Card>
  );
}
