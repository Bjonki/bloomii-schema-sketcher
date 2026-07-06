import { SectionCard, Select, Badge, type Tone } from "@/components/ui";
import { PERMISSION_LABELS, TOOL_PERMISSION_OPTIONS, type McpToolPolicy, type ToolPermission } from "@/lib/mcp";

const PERM_TONE: Record<ToolPermission, Tone> = { disabled: "slate", read_only: "green", requires_approval: "amber", allowed: "blue" };

/** Per-tool policy editor for a server (permission, confirmation, audit). */
export function McpToolPolicyEditor({
  serverName,
  policies,
  onPatch,
}: {
  serverName: string;
  policies: McpToolPolicy[];
  onPatch: (policyId: string, patch: Partial<McpToolPolicy>) => void;
}) {
  return (
    <SectionCard title={`Tool policies — ${serverName}`} description="Default deny. Set the permission per tool; writes and high-risk tools should require approval.">
      {policies.length === 0 ? (
        <p className="text-sm text-slate-500">No tools/policies for this server.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-greenhouse-100 text-slate-500">
                <th className="py-1.5 pr-3">Tool</th>
                <th className="py-1.5 pr-3">Permission</th>
                <th className="py-1.5 pr-3">Confirm</th>
                <th className="py-1.5 pr-3">Max result</th>
                <th className="py-1.5 pr-3">Audit</th>
              </tr>
            </thead>
            <tbody>
              {policies.map((p) => (
                <tr key={p.id} className="border-b border-greenhouse-50 align-middle">
                  <td className="py-2 pr-3 font-medium text-slate-700">{p.toolName}</td>
                  <td className="py-2 pr-3">
                    <div className="flex items-center gap-1.5">
                      <Badge tone={PERM_TONE[p.permission]}>{PERMISSION_LABELS[p.permission]}</Badge>
                      <Select value={p.permission} onChange={(v) => onPatch(p.id, { permission: v as ToolPermission })} options={TOOL_PERMISSION_OPTIONS} className="w-40 text-[11px]" />
                    </div>
                  </td>
                  <td className="py-2 pr-3">
                    <button
                      onClick={() => onPatch(p.id, { requiresUserConfirmation: !p.requiresUserConfirmation })}
                      className={`rounded-full border px-2 py-0.5 text-[11px] ${p.requiresUserConfirmation ? "border-amber-200 bg-amber-50 text-amber-700" : "border-slate-200 bg-slate-50 text-slate-500"}`}
                    >
                      {p.requiresUserConfirmation ? "required" : "off"}
                    </button>
                  </td>
                  <td className="py-2 pr-3 tabular-nums text-slate-500">{p.maxResultSize}</td>
                  <td className="py-2 pr-3">
                    <button
                      onClick={() => onPatch(p.id, { auditLevel: p.auditLevel === "full" ? "minimal" : "full" })}
                      className="rounded-full border border-greenhouse-100 bg-white px-2 py-0.5 text-[11px] text-slate-600"
                    >
                      {p.auditLevel}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="mt-3 rounded-lg border border-greenhouse-100 bg-greenhouse-50/50 px-3 py-2 text-[11px] text-slate-500">
        Default deny is always enforced — no tool runs unless server + tool + policy + arguments + approval all pass.
      </p>
    </SectionCard>
  );
}
