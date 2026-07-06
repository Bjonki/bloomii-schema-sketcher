import { useMemo, useState } from "react";
import { Share2, Download, Unlink } from "lucide-react";
import { useCockpitInput } from "@/components/shared/useCockpitInput";
import { Badge, Button, Card, PanelHeader, SectionCard } from "@/components/ui";
import { downloadTextFile, makeFilename } from "@/lib/export";
import {
  GRAPH_DISCLAIMER,
  NODE_TYPE_LABEL,
  buildGraphIndex,
  buildHardwareKnowledgeGraph,
  computeGraphSummary,
  exportGraphEdgesCsv,
  exportGraphHealthReport,
  exportGraphJson,
  exportGraphNodesCsv,
  exportNodeNeighborhoodMarkdown,
  exportOrphansAndGapsMarkdown,
  getGraphHealthIssues,
  getOrphanNodes,
  nodeTypeTone,
} from "@/lib/graph";
import { GraphOverview } from "./GraphOverview";
import { GraphExplorer } from "./GraphExplorer";
import { GraphQueryPanel } from "./GraphQueryPanel";
import { GraphHealthPanel } from "./GraphHealthPanel";

type Tab = "overview" | "explorer" | "queries" | "health" | "orphans" | "export";
const TABS: { key: Tab; label: string }[] = [
  { key: "overview", label: "Overview" },
  { key: "explorer", label: "Explorer" },
  { key: "queries", label: "Queries" },
  { key: "health", label: "Graph Health" },
  { key: "orphans", label: "Orphans & Gaps" },
  { key: "export", label: "Export" },
];

export function KnowledgeGraphPage() {
  const input = useCockpitInput();
  const [tab, setTab] = useState<Tab>("overview");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState("");

  const graph = useMemo(() => buildHardwareKnowledgeGraph(input), [input]);
  const index = useMemo(() => buildGraphIndex(graph), [graph]);
  const ctx = useMemo(() => ({ hardExclusions: input.project.hardExclusions }), [input.project.hardExclusions]);
  const healthIssues = useMemo(() => getGraphHealthIssues(index, graph, ctx), [index, graph, ctx]);
  const summary = useMemo(() => computeGraphSummary(graph, index, healthIssues), [graph, index, healthIssues]);
  const orphans = useMemo(() => getOrphanNodes(index), [index]);

  const select = (id: string) => { setSelectedId(id); setTab("explorer"); };
  const download = (base: string, ext: string, content: string, mime: string) => {
    downloadTextFile(makeFilename(input.project, base, ext), content, mime);
    setStatusMsg(`Downloaded ${base}.${ext}`);
  };
  const exportNeighborhood = (id: string) => {
    download(`neighborhood_${id.replace(/[^a-z0-9]+/gi, "_")}`, "md", exportNodeNeighborhoodMarkdown(index, id, 2), "text/markdown");
  };

  return (
    <div className="space-y-4">
      <PanelHeader
        title="Hardware Knowledge Graph"
        description="A typed, derived dependency graph connecting requirements, hardware, firmware, telemetry, tests, FMEA, revisions and compliance — to answer 'what implements this?', 'what breaks if this changes?' and 'what's orphaned?'."
      />

      <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
        <Share2 size={14} className="mt-0.5 shrink-0" />
        <span>{GRAPH_DISCLAIMER}</span>
      </div>

      <div className="flex flex-wrap gap-1 border-b border-greenhouse-100">
        {TABS.map((t) => (
          <button key={t.key} onClick={() => setTab(t.key)} className={`border-b-2 px-3 py-2 text-sm font-medium transition-colors ${tab === t.key ? "border-greenhouse-500 text-greenhouse-700" : "border-transparent text-slate-500 hover:text-slate-700"}`}>{t.label}</button>
        ))}
      </div>

      {tab === "overview" && <GraphOverview summary={summary} healthIssues={healthIssues} onSelect={select} />}
      {tab === "explorer" && <GraphExplorer graph={graph} index={index} healthIssues={healthIssues} selectedId={selectedId} onSelect={setSelectedId} onImpact={() => setTab("queries")} onExportNeighborhood={exportNeighborhood} />}
      {tab === "queries" && <GraphQueryPanel graph={graph} index={index} ctx={ctx} selectedId={selectedId} onSelect={select} />}
      {tab === "health" && <GraphHealthPanel healthIssues={healthIssues} index={index} onSelect={select} />}

      {tab === "orphans" && (
        <SectionCard title="Orphans & gaps" description="Nodes with no relationships, and the traceability gaps derived from the graph.">
          <div className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-slate-700"><Unlink size={15} className="text-amber-600" /> Orphan nodes ({orphans.length})</div>
          {orphans.length === 0 ? (
            <p className="text-xs text-greenhouse-600">No orphan nodes — every node has at least one relationship.</p>
          ) : (
            <ul className="grid grid-cols-1 gap-1 md:grid-cols-2">
              {orphans.map((n) => (
                <li key={n.id}>
                  <button onClick={() => select(n.id)} className="flex w-full items-center gap-1.5 rounded-lg border border-greenhouse-100 bg-white px-2 py-1 text-left text-xs hover:bg-greenhouse-50">
                    <Badge tone={nodeTypeTone(n.nodeType)}>{NODE_TYPE_LABEL[n.nodeType]}</Badge>
                    <span className="truncate font-medium text-slate-700">{n.label}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>
      )}

      {tab === "export" && (
        <SectionCard title="Exports" description="Deterministic knowledge-graph artifacts. Coverage reflects the links captured in the app.">
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => download("hardware_knowledge_graph", "json", exportGraphJson(graph), "application/json")}><Download size={14} /> hardware_knowledge_graph.json</Button>
            <Button onClick={() => download("graph_nodes", "csv", exportGraphNodesCsv(graph), "text/csv")}><Download size={14} /> graph_nodes.csv</Button>
            <Button onClick={() => download("graph_edges", "csv", exportGraphEdgesCsv(graph), "text/csv")}><Download size={14} /> graph_edges.csv</Button>
            <Button onClick={() => download("graph_health_report", "md", exportGraphHealthReport(healthIssues), "text/markdown")}><Download size={14} /> graph_health_report.md</Button>
            <Button onClick={() => download("graph_orphans_and_gaps", "md", exportOrphansAndGapsMarkdown(index, healthIssues), "text/markdown")}><Download size={14} /> graph_orphans_and_gaps.md</Button>
            <Button onClick={() => selectedId && exportNeighborhood(selectedId)} disabled={!selectedId}><Download size={14} /> selected_node_neighborhood.md</Button>
          </div>
          {!selectedId && <p className="mt-2 text-[11px] text-slate-400">Select a node in the Explorer to enable the neighborhood export.</p>}
        </SectionCard>
      )}

      {statusMsg && <p className="text-xs text-greenhouse-700">{statusMsg}</p>}

      <Card className="p-3">
        <p className="text-[11px] text-slate-400">{summary.totalNodes} nodes · {summary.totalEdges} edges · {healthIssues.length} health issue(s). Rebuilt deterministically from the project state.</p>
      </Card>
    </div>
  );
}
