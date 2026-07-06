import { ArrowRight, ArrowLeft } from "lucide-react";
import { Badge } from "@/components/ui";
import {
  CONFIDENCE_TONE,
  NODE_TYPE_LABEL,
  RELATIONSHIP_LABEL,
  nodeTypeTone,
  type GraphEdge,
  type GraphIndex,
} from "@/lib/graph";

export function GraphRelationshipTable({
  title,
  edges,
  index,
  direction,
  onSelect,
}: {
  title: string;
  edges: GraphEdge[];
  index: GraphIndex;
  direction: "outgoing" | "incoming";
  onSelect: (id: string) => void;
}) {
  if (edges.length === 0) return <p className="text-xs text-slate-400">No {direction} relationships.</p>;
  return (
    <div>
      <h4 className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">{title} ({edges.length})</h4>
      <ul className="space-y-1">
        {edges.map((e) => {
          const otherId = direction === "outgoing" ? e.targetNodeId : e.sourceNodeId;
          const other = index.nodesById.get(otherId);
          if (!other) return null;
          return (
            <li key={e.id} className="flex items-center gap-1.5 rounded-lg border border-greenhouse-100 bg-white px-2 py-1 text-xs">
              {direction === "outgoing" ? <ArrowRight size={12} className="text-slate-400" /> : <ArrowLeft size={12} className="text-slate-400" />}
              <span className="italic text-slate-500">{RELATIONSHIP_LABEL[e.relationshipType]}</span>
              <button onClick={() => onSelect(otherId)} className="font-medium text-greenhouse-700 hover:underline">{other.label}</button>
              <Badge tone={nodeTypeTone(other.nodeType)}>{NODE_TYPE_LABEL[other.nodeType]}</Badge>
              <Badge tone={CONFIDENCE_TONE[e.confidence]}>{e.confidence}</Badge>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
