import { Check, X, ShieldAlert } from "lucide-react";
import { Card, SectionCard, Badge, Button, type Tone } from "@/components/ui";
import { RISK_LABELS, type InvocationStatus, type McpInvocation, type RiskLevel } from "@/lib/mcp";

const RISK_TONE: Record<RiskLevel, Tone> = { low: "slate", medium: "blue", high: "orange", critical: "red" };
const STATUS_TONE: Record<InvocationStatus, Tone> = {
  queued: "amber",
  running: "blue",
  succeeded: "green",
  failed: "red",
  blocked_by_policy: "red",
  timed_out: "orange",
};

/** Approval queue: review high-risk / write invocations before execution. */
export function McpInvocationReview({
  invocations,
  busyId,
  onApprove,
  onReject,
}: {
  invocations: McpInvocation[];
  busyId: string | null;
  onApprove: (inv: McpInvocation) => void;
  onReject: (inv: McpInvocation) => void;
}) {
  const pending = invocations.filter((i) => i.approvalStatus === "pending");
  const recent = invocations.filter((i) => i.approvalStatus !== "pending").slice(0, 12);

  return (
    <div className="space-y-4">
      <SectionCard title={`Approval queue (${pending.length})`} description="High-risk and write operations require explicit approval before the gateway runs them.">
        {pending.length === 0 ? (
          <p className="text-sm text-slate-500">No invocations awaiting approval.</p>
        ) : (
          <div className="space-y-2">
            {pending.map((inv) => (
              <Card key={inv.id} className="p-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="mb-1 flex flex-wrap items-center gap-1.5">
                      <Badge tone={RISK_TONE[inv.riskLevel]}><ShieldAlert size={11} /> {RISK_LABELS[inv.riskLevel]} risk</Badge>
                      <Badge tone="slate">{inv.serverName}</Badge>
                      <Badge tone="violet">{inv.toolName}</Badge>
                      <Badge tone="slate">by {inv.requestedBy}</Badge>
                    </div>
                    {inv.reason && <p className="text-xs text-slate-600">Reason: {inv.reason}</p>}
                    <p className="mt-0.5 text-[11px] text-slate-400">Arguments: {JSON.stringify(inv.arguments).slice(0, 200)}</p>
                    {inv.policyReason && <p className="text-[11px] text-amber-700">{inv.policyReason}</p>}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Button variant="primary" onClick={() => onApprove(inv)} disabled={busyId === inv.id}><Check size={14} /> Approve</Button>
                    <Button variant="danger" onClick={() => onReject(inv)} disabled={busyId === inv.id}><X size={14} /> Reject</Button>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        )}
      </SectionCard>

      {recent.length > 0 && (
        <SectionCard title="Recent invocations">
          <ul className="space-y-1.5">
            {recent.map((inv) => (
              <li key={inv.id} className="flex flex-wrap items-center gap-2 rounded-lg border border-greenhouse-100 bg-white px-3 py-2 text-xs">
                <Badge tone={STATUS_TONE[inv.status]}>{inv.status.replace(/_/g, " ")}</Badge>
                <span className="text-slate-500">{inv.serverName}</span>
                <span className="font-medium text-slate-700">{inv.toolName}</span>
                {inv.resultSummary && <span className="ml-auto max-w-[280px] truncate text-slate-400">{inv.resultSummary}</span>}
              </li>
            ))}
          </ul>
        </SectionCard>
      )}
    </div>
  );
}
