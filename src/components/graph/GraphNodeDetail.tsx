import { ExternalLink, Copy, FileDown, Crosshair } from "lucide-react";
import { useProjectStore, type Section } from "@/store/useProjectStore";
import { Badge, Button, Card } from "@/components/ui";
import { copyToClipboard } from "@/lib/export";
import {
  HEALTH_SEVERITY_TONE,
  NODE_SECTION,
  NODE_TYPE_LABEL,
  nodeTypeTone,
  incoming,
  outgoing,
  type GraphHealthIssue,
  type GraphIndex,
  type GraphNode,
} from "@/lib/graph";
import { GraphRelationshipTable } from "./GraphRelationshipTable";

export function GraphNodeDetail({
  node,
  index,
  healthIssues,
  onSelect,
  onImpact,
  onExportNeighborhood,
}: {
  node: GraphNode;
  index: GraphIndex;
  healthIssues: GraphHealthIssue[];
  onSelect: (id: string) => void;
  onImpact: (id: string) => void;
  onExportNeighborhood: (id: string) => void;
}) {
  const setSection = useProjectStore((s) => s.setSection);
  const outEdges = outgoing(index, node.id).filter((e) => e.sourceNodeId === node.id);
  const inEdges = incoming(index, node.id).filter((e) => e.targetNodeId === node.id);
  const related = healthIssues.filter((i) => i.nodeIds.includes(node.id));

  const summary = `${node.label} (${NODE_TYPE_LABEL[node.nodeType]}) — ${node.title}. Source: ${node.sourceModule}/${node.sourceId}. In: ${inEdges.length}, Out: ${outEdges.length}.`;

  return (
    <Card className="p-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-1.5">
            <Badge tone={nodeTypeTone(node.nodeType)}>{NODE_TYPE_LABEL[node.nodeType]}</Badge>
            <span className="font-mono text-[11px] text-slate-400">{node.sourceModule}/{node.sourceId}</span>
          </div>
          <h3 className="mt-0.5 text-base font-bold text-greenhouse-800">{node.label}</h3>
          <p className="text-xs text-slate-600">{node.title}</p>
        </div>
        <div className="flex flex-wrap justify-end gap-1">
          {node.status && <Badge tone="slate">{node.status}</Badge>}
          {node.severity && <Badge tone="amber">{node.severity}</Badge>}
        </div>
      </div>

      {node.description && <p className="mt-2 text-xs text-slate-500">{node.description}</p>}

      {Object.keys(node.metadata).length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {Object.entries(node.metadata).map(([k, v]) => (
            <span key={k} className="rounded-full border border-greenhouse-100 bg-greenhouse-50 px-2 py-0.5 text-[10px] text-greenhouse-800">{k}: {String(v)}</span>
          ))}
        </div>
      )}

      <div className="mt-3 flex flex-wrap gap-2">
        <Button onClick={() => setSection(NODE_SECTION[node.nodeType] as Section)}><ExternalLink size={13} /> Open source module</Button>
        <Button onClick={() => copyToClipboard(summary)}><Copy size={13} /> Copy summary</Button>
        <Button onClick={() => onExportNeighborhood(node.id)}><FileDown size={13} /> Export neighborhood</Button>
        <Button onClick={() => onImpact(node.id)} variant="primary"><Crosshair size={13} /> Impact analysis</Button>
      </div>

      <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
        <GraphRelationshipTable title="Outgoing" edges={outEdges} index={index} direction="outgoing" onSelect={onSelect} />
        <GraphRelationshipTable title="Incoming" edges={inEdges} index={index} direction="incoming" onSelect={onSelect} />
      </div>

      {related.length > 0 && (
        <div className="mt-3">
          <h4 className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Related health issues ({related.length})</h4>
          <ul className="space-y-1">
            {related.map((i) => (
              <li key={i.id} className="flex items-center gap-1.5 text-xs text-slate-600">
                <Badge tone={HEALTH_SEVERITY_TONE[i.severity]}>{i.severity}</Badge>
                {i.title}
              </li>
            ))}
          </ul>
        </div>
      )}
    </Card>
  );
}
