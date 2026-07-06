import { useState } from "react";
import { Play } from "lucide-react";
import { Badge, Card, Select } from "@/components/ui";
import {
  HEALTH_SEVERITY_TONE,
  NODE_TYPE_LABEL,
  PREDEFINED_QUERIES,
  runNamedQuery,
  nodeTypeTone,
  type GraphHealthContext,
  type GraphIndex,
  type GraphQueryResult,
  type HardwareGraph,
} from "@/lib/graph";

export function GraphQueryPanel({
  graph,
  index,
  ctx,
  selectedId,
  onSelect,
}: {
  graph: HardwareGraph;
  index: GraphIndex;
  ctx: GraphHealthContext;
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  const [result, setResult] = useState<GraphQueryResult | null>(null);
  const [focus, setFocus] = useState<string>(selectedId ?? "");

  const run = (queryId: string, needsFocus?: boolean) => {
    setResult(runNamedQuery(index, graph, ctx, queryId, needsFocus ? (focus || selectedId || undefined) : undefined));
  };

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
      <Card className="p-3">
        <h3 className="mb-2 text-sm font-semibold text-slate-700">Predefined queries</h3>
        <div className="mb-2">
          <label className="mb-0.5 block text-[10px] text-slate-400">Focus node (for impact query)</label>
          <Select value={focus} onChange={setFocus} options={[{ value: "", label: selectedId ? index.nodesById.get(selectedId)?.label ?? "— selected —" : "— none —" }, ...graph.nodes.filter((n) => n.nodeType === "block" || n.nodeType === "connector").map((n) => ({ value: n.id, label: n.label }))]} />
        </div>
        <div className="space-y-1.5">
          {PREDEFINED_QUERIES.map((q) => (
            <button key={q.id} onClick={() => run(q.id, q.needsFocus)} className="flex w-full items-start gap-1.5 rounded-lg border border-greenhouse-100 bg-white px-2 py-1.5 text-left text-xs hover:bg-greenhouse-50">
              <Play size={12} className="mt-0.5 shrink-0 text-greenhouse-600" />
              <span><span className="font-medium text-slate-700">{q.title}</span><br /><span className="text-[10px] text-slate-400">{q.description}</span></span>
            </button>
          ))}
        </div>
      </Card>

      <Card className="p-3">
        {!result ? (
          <p className="py-8 text-center text-sm text-slate-400">Run a query to see matching nodes and issues.</p>
        ) : (
          <div>
            <div className="mb-2">
              <h3 className="text-sm font-semibold text-slate-700">{result.title}</h3>
              <p className="text-xs text-slate-500">{result.summary}</p>
            </div>
            {result.healthIssues.length > 0 && (
              <div className="mb-3 space-y-1">
                {result.healthIssues.slice(0, 6).map((i) => (
                  <div key={i.id} className="flex items-center gap-1.5 text-xs"><Badge tone={HEALTH_SEVERITY_TONE[i.severity]}>{i.severity}</Badge>{i.title}</div>
                ))}
              </div>
            )}
            {result.nodes.length === 0 ? (
              <p className="text-xs text-greenhouse-600">No matching nodes — nothing to flag for this query.</p>
            ) : (
              <ul className="max-h-[460px] space-y-1 overflow-y-auto">
                {result.nodes.map((n) => (
                  <li key={n.id}>
                    <button onClick={() => onSelect(n.id)} className="flex w-full items-center gap-1.5 rounded-lg border border-greenhouse-100 bg-white px-2 py-1 text-left text-xs hover:bg-greenhouse-50">
                      <Badge tone={nodeTypeTone(n.nodeType)}>{NODE_TYPE_LABEL[n.nodeType]}</Badge>
                      <span className="truncate font-medium text-slate-700">{n.label}</span>
                      <span className="truncate text-[10px] text-slate-400">{n.title}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </Card>
    </div>
  );
}
