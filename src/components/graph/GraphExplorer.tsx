import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { Badge, Card, Select } from "@/components/ui";
import {
  NODE_TYPES,
  NODE_TYPE_LABEL,
  getNodeNeighborhood,
  nodeTypeTone,
  type GraphHealthIssue,
  type GraphIndex,
  type GraphNode,
  type HardwareGraph,
  type NodeType,
} from "@/lib/graph";
import { GraphNodeDetail } from "./GraphNodeDetail";

function NeighborhoodSvg({ index, nodeId }: { index: GraphIndex; nodeId: string }) {
  const sub = useMemo(() => getNodeNeighborhood(index, nodeId, 1), [index, nodeId]);
  const center = index.nodesById.get(nodeId);
  if (!center) return null;
  const neighbors = sub.nodes.filter((n) => n.id !== nodeId).slice(0, 12);
  const cx = 200, cy = 110, r = 84;
  const pos = new Map<string, { x: number; y: number }>();
  pos.set(nodeId, { x: cx, y: cy });
  neighbors.forEach((n, i) => {
    const a = (i / Math.max(1, neighbors.length)) * Math.PI * 2;
    pos.set(n.id, { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) });
  });
  return (
    <svg viewBox="0 0 400 220" className="w-full rounded-lg border border-greenhouse-100 bg-white">
      {sub.edges.map((e) => {
        const a = pos.get(e.sourceNodeId), b = pos.get(e.targetNodeId);
        if (!a || !b) return null;
        return <line key={e.id} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#cbd5e1" strokeWidth={1} />;
      })}
      {[center, ...neighbors].map((n) => {
        const p = pos.get(n.id)!;
        const isCenter = n.id === nodeId;
        return (
          <g key={n.id}>
            <circle cx={p.x} cy={p.y} r={isCenter ? 8 : 5} fill={isCenter ? "#16a34a" : "#94a3b8"} />
            <text x={p.x} y={p.y - 10} textAnchor="middle" className="fill-slate-600" fontSize={8}>{n.label.slice(0, 16)}</text>
          </g>
        );
      })}
    </svg>
  );
}

export function GraphExplorer({
  graph,
  index,
  healthIssues,
  selectedId,
  onSelect,
  onImpact,
  onExportNeighborhood,
}: {
  graph: HardwareGraph;
  index: GraphIndex;
  healthIssues: GraphHealthIssue[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onImpact: (id: string) => void;
  onExportNeighborhood: (id: string) => void;
}) {
  const [typeFilter, setTypeFilter] = useState<NodeType | "all">("all");
  const [moduleFilter, setModuleFilter] = useState("all");
  const [search, setSearch] = useState("");

  const modules = useMemo(() => [...index.nodesBySourceModule.keys()].sort(), [index]);
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return graph.nodes.filter((n) =>
      (typeFilter === "all" || n.nodeType === typeFilter) &&
      (moduleFilter === "all" || n.sourceModule === moduleFilter) &&
      (!q || `${n.label} ${n.title} ${n.sourceId}`.toLowerCase().includes(q)),
    );
  }, [graph.nodes, typeFilter, moduleFilter, search]);

  const selected = selectedId ? index.nodesById.get(selectedId) ?? null : null;

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
      <Card className="p-3">
        <div className="mb-2 space-y-2">
          <div className="flex items-center gap-1.5 rounded-lg border border-greenhouse-100 px-2">
            <Search size={13} className="text-slate-400" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search nodes…" className="w-full bg-transparent py-1.5 text-sm outline-none" />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Select value={typeFilter} onChange={(v) => setTypeFilter(v as NodeType | "all")} options={[{ value: "all", label: "All types" }, ...NODE_TYPES.filter((t) => t !== "unknown").map((t) => ({ value: t, label: NODE_TYPE_LABEL[t] }))]} />
            <Select value={moduleFilter} onChange={setModuleFilter} options={[{ value: "all", label: "All modules" }, ...modules.map((m) => ({ value: m, label: m }))]} />
          </div>
        </div>
        <div className="text-[11px] text-slate-400">{filtered.length} node(s)</div>
        <ul className="mt-1 max-h-[520px] space-y-1 overflow-y-auto">
          {filtered.slice(0, 300).map((n: GraphNode) => (
            <li key={n.id}>
              <button onClick={() => onSelect(n.id)} className={`flex w-full items-center gap-1.5 rounded-lg border px-2 py-1 text-left text-xs transition-colors ${selectedId === n.id ? "border-greenhouse-400 bg-greenhouse-50" : "border-greenhouse-100 hover:bg-greenhouse-50"}`}>
                <Badge tone={nodeTypeTone(n.nodeType)}>{NODE_TYPE_LABEL[n.nodeType]}</Badge>
                <span className="truncate font-medium text-slate-700">{n.label}</span>
              </button>
            </li>
          ))}
        </ul>
      </Card>

      <div className="space-y-3">
        {selected ? (
          <>
            <GraphNodeDetail node={selected} index={index} healthIssues={healthIssues} onSelect={onSelect} onImpact={onImpact} onExportNeighborhood={onExportNeighborhood} />
            <Card className="p-3">
              <h4 className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Neighborhood (depth 1)</h4>
              <NeighborhoodSvg index={index} nodeId={selected.id} />
            </Card>
          </>
        ) : (
          <Card className="p-6"><p className="text-center text-sm text-slate-400">Select a node to inspect its relationships.</p></Card>
        )}
      </div>
    </div>
  );
}
