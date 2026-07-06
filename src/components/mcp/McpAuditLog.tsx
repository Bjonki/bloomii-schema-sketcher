import { Download } from "lucide-react";
import { SectionCard, Badge, Button, Select, type Tone } from "@/components/ui";
import { RISK_LABELS, type InvocationStatus, type McpAuditEvent, type RiskLevel } from "@/lib/mcp";

const RISK_TONE: Record<RiskLevel, Tone> = { low: "slate", medium: "blue", high: "orange", critical: "red" };
const STATUS_TONE: Record<InvocationStatus, Tone> = {
  queued: "amber",
  running: "blue",
  succeeded: "green",
  failed: "red",
  blocked_by_policy: "red",
  timed_out: "orange",
};

const STATUS_OPTIONS = [
  { value: "", label: "All statuses" },
  { value: "succeeded", label: "Succeeded" },
  { value: "blocked_by_policy", label: "Blocked by policy" },
  { value: "failed", label: "Failed" },
  { value: "queued", label: "Queued" },
];

/** Audit log of all gateway calls (allowed, denied, approved) with filters + export. */
export function McpAuditLog({
  events,
  statusFilter,
  onStatusFilter,
  onExport,
}: {
  events: McpAuditEvent[];
  statusFilter: string;
  onStatusFilter: (v: string) => void;
  onExport: () => void;
}) {
  return (
    <SectionCard
      title={`MCP audit log (${events.length})`}
      description="Every gateway call is audited. Arguments are hashed; secrets are never stored."
      actions={
        <div className="flex items-center gap-1.5">
          <Select value={statusFilter} onChange={onStatusFilter} options={STATUS_OPTIONS} className="w-44 text-xs" />
          <Button variant="ghost" onClick={onExport} disabled={events.length === 0}><Download size={14} /> Export CSV</Button>
        </div>
      }
    >
      {events.length === 0 ? (
        <p className="text-sm text-slate-500">No audit events yet.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-greenhouse-100 text-slate-500">
                <th className="py-1.5 pr-3">Time</th>
                <th className="py-1.5 pr-3">User</th>
                <th className="py-1.5 pr-3">Server</th>
                <th className="py-1.5 pr-3">Tool</th>
                <th className="py-1.5 pr-3">By</th>
                <th className="py-1.5 pr-3">Approval</th>
                <th className="py-1.5 pr-3">Status</th>
                <th className="py-1.5 pr-3">Risk</th>
                <th className="py-1.5 pr-3">Args#</th>
              </tr>
            </thead>
            <tbody>
              {events.map((e) => (
                <tr key={e.id} className="border-b border-greenhouse-50">
                  <td className="py-2 pr-3 text-slate-400">{new Date(e.timestamp).toLocaleString()}</td>
                  <td className="py-2 pr-3 text-slate-500">{e.userId}</td>
                  <td className="py-2 pr-3 text-slate-500">{e.serverName}</td>
                  <td className="py-2 pr-3 font-medium text-slate-700">{e.toolName}</td>
                  <td className="py-2 pr-3 text-slate-500">{e.requestedBy}</td>
                  <td className="py-2 pr-3 text-slate-500">{e.approvalStatus.replace(/_/g, " ")}</td>
                  <td className="py-2 pr-3"><Badge tone={STATUS_TONE[e.status]}>{e.status.replace(/_/g, " ")}</Badge></td>
                  <td className="py-2 pr-3"><Badge tone={RISK_TONE[e.riskLevel]}>{RISK_LABELS[e.riskLevel]}</Badge></td>
                  <td className="py-2 pr-3 font-mono text-slate-400">{e.argumentsHash}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </SectionCard>
  );
}
