import { useState } from "react";
import { Server, ChevronDown, ChevronRight, ShieldAlert, Wrench } from "lucide-react";
import { Card, Badge, Button, Toggle, type Tone } from "@/components/ui";
import {
  SERVER_TYPE_LABELS,
  type DefaultPermission,
  type McpServerConfig,
  type McpToolDescriptor,
} from "@/lib/mcp";

const PERM_TONE: Record<DefaultPermission, Tone> = { disabled: "slate", read_only: "green", request_approval: "amber", allowed: "blue" };

/** MCP server registry: enable/disable, permission, discovered tools. */
export function McpServerRegistry({
  servers,
  toolsByServer,
  loadingTools,
  onToggle,
  onLoadTools,
  onSelectServer,
}: {
  servers: McpServerConfig[];
  toolsByServer: Record<string, McpToolDescriptor[]>;
  loadingTools: string | null;
  onToggle: (server: McpServerConfig, enabled: boolean) => void;
  onLoadTools: (server: McpServerConfig) => void;
  onSelectServer: (server: McpServerConfig) => void;
}) {
  const [expanded, setExpanded] = useState<string | null>(null);

  const toggleExpand = (s: McpServerConfig) => {
    if (expanded === s.id) {
      setExpanded(null);
    } else {
      setExpanded(s.id);
      if (!toolsByServer[s.id]) onLoadTools(s);
    }
  };

  return (
    <div className="space-y-2">
      {servers.map((s) => {
        const isOpen = expanded === s.id;
        const tools = toolsByServer[s.id] ?? [];
        return (
          <Card key={s.id} className="p-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="mb-1 flex flex-wrap items-center gap-1.5">
                  <Server size={14} className="text-slate-400" />
                  <span className="text-sm font-medium text-slate-800">{s.name}</span>
                  <Badge tone="slate">{SERVER_TYPE_LABELS[s.serverType]}</Badge>
                  <Badge tone={PERM_TONE[s.defaultPermission]}>{s.defaultPermission.replace("_", " ")}</Badge>
                  <Badge tone="slate">{s.transport}</Badge>
                  {s.community && <Badge tone="amber"><ShieldAlert size={11} /> review</Badge>}
                </div>
                <p className="text-xs text-slate-500">{s.notes}</p>
                {s.environmentSecretsRefs.length > 0 && <p className="mt-0.5 text-[11px] text-slate-400">Secrets (Key Vault refs): {s.environmentSecretsRefs.join(", ")}</p>}
              </div>
              <div className="flex w-40 shrink-0 flex-col items-end gap-1.5">
                <Toggle checked={s.enabled} onChange={(v) => onToggle(s, v)} label={s.enabled ? "Enabled" : "Disabled"} />
              </div>
            </div>
            <div className="mt-2 flex items-center gap-2">
              <button onClick={() => toggleExpand(s)} className="flex items-center gap-1 text-xs font-medium text-greenhouse-700">
                {isOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                <Wrench size={12} /> Tools{toolsByServer[s.id] ? ` (${tools.length})` : ""}
              </button>
              <Button variant="ghost" onClick={() => onSelectServer(s)}>Edit policies</Button>
            </div>
            {isOpen && (
              <div className="mt-2">
                {loadingTools === s.id ? (
                  <p className="text-xs text-slate-400">Discovering tools…</p>
                ) : tools.length === 0 ? (
                  <p className="text-xs text-slate-400">No tools discovered.</p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {tools.map((t) => (
                      <span key={t.name} title={t.description} className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] ${t.writeOperation ? "border-orange-200 bg-orange-50 text-orange-700" : "border-greenhouse-100 bg-white text-slate-600"}`}>
                        {t.name}{t.writeOperation ? " ✎" : ""}{s.blockedTools.includes(t.name) ? " ⛔" : ""}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}
          </Card>
        );
      })}
    </div>
  );
}
