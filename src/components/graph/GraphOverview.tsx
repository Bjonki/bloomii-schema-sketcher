import type { ReactNode } from "react";
import { Boxes, Share2, AlertTriangle, Unlink } from "lucide-react";
import { Badge, Card } from "@/components/ui";
import {
  HEALTH_SEVERITY_TONE,
  NODE_TYPE_LABEL,
  RELATIONSHIP_LABEL,
  nodeTypeTone,
  type GraphHealthIssue,
  type GraphSummary,
} from "@/lib/graph";

function Stat({ icon, label, value, tone }: { icon: ReactNode; label: string; value: number | string; tone?: string }) {
  return (
    <Card className="p-3">
      <div className="flex items-center gap-1.5 text-[11px] text-slate-500">{icon} {label}</div>
      <div className={`mt-0.5 text-2xl font-bold ${tone ?? "text-greenhouse-800"}`}>{value}</div>
    </Card>
  );
}

export function GraphOverview({
  summary,
  healthIssues,
  onSelect,
}: {
  summary: GraphSummary;
  healthIssues: GraphHealthIssue[];
  onSelect: (id: string) => void;
}) {
  const bySeverity = (["critical", "error", "warning", "info"] as const).map((s) => ({ s, n: healthIssues.filter((i) => i.severity === s).length }));
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2.5 md:grid-cols-4">
        <Stat icon={<Boxes size={12} />} label="Nodes" value={summary.totalNodes} />
        <Stat icon={<Share2 size={12} />} label="Edges" value={summary.totalEdges} />
        <Stat icon={<Unlink size={12} />} label="Orphans" value={summary.orphanCount} tone={summary.orphanCount ? "text-amber-600" : undefined} />
        <Stat icon={<AlertTriangle size={12} />} label="Critical/error issues" value={summary.criticalIssues} tone={summary.criticalIssues ? "text-red-600" : undefined} />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card className="p-4">
          <h3 className="mb-2 text-sm font-semibold text-slate-700">Nodes by type</h3>
          <div className="flex flex-wrap gap-1.5">
            {summary.nodesByType.map((t) => (
              <span key={t.type} className="inline-flex items-center gap-1 rounded-full border border-greenhouse-100 px-2 py-0.5 text-[11px]">
                <Badge tone={nodeTypeTone(t.type)}>{NODE_TYPE_LABEL[t.type]}</Badge>
                <span className="font-semibold text-slate-700">{t.count}</span>
              </span>
            ))}
          </div>
        </Card>
        <Card className="p-4">
          <h3 className="mb-2 text-sm font-semibold text-slate-700">Edges by relationship</h3>
          <div className="flex flex-wrap gap-1.5">
            {summary.edgesByRelationship.map((r) => (
              <span key={r.relationship} className="rounded-full border border-greenhouse-100 bg-white px-2 py-0.5 text-[11px] text-slate-600">
                {RELATIONSHIP_LABEL[r.relationship]}: <span className="font-semibold">{r.count}</span>
              </span>
            ))}
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card className="p-4">
          <h3 className="mb-2 text-sm font-semibold text-slate-700">Graph health summary</h3>
          <div className="flex flex-wrap gap-2">
            {bySeverity.map(({ s, n }) => (
              <span key={s} className="inline-flex items-center gap-1.5 text-xs">
                <Badge tone={HEALTH_SEVERITY_TONE[s]}>{s}</Badge>
                <span className="font-semibold text-slate-700">{n}</span>
              </span>
            ))}
          </div>
        </Card>
        <Card className="p-4">
          <h3 className="mb-2 text-sm font-semibold text-slate-700">Top connected artifacts</h3>
          <ul className="space-y-1">
            {summary.topConnected.map((n) => (
              <li key={n.id} className="flex items-center justify-between gap-2 text-xs">
                <button onClick={() => onSelect(n.id)} className="flex items-center gap-1.5 text-left text-greenhouse-700 hover:underline">
                  <Badge tone={nodeTypeTone(n.type)}>{NODE_TYPE_LABEL[n.type]}</Badge>{n.label}
                </button>
                <span className="text-slate-400">{n.degree} link(s)</span>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  );
}
