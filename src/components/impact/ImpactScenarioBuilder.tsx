import { useMemo, useState } from "react";
import { Search, Play } from "lucide-react";
import { Badge, Button, Card, Field, Select, TextArea } from "@/components/ui";
import { NODE_TYPES, NODE_TYPE_LABEL, nodeTypeTone, type GraphIndex, type NodeType } from "@/lib/graph";
import {
  IMPACT_TARGET_STAGES,
  SCENARIO_TYPES,
  SCENARIO_TYPE_LABEL,
  TARGET_STAGE_LABEL,
  newScenario,
  type ImpactScenario,
  type ImpactTargetStage,
  type ScenarioType,
} from "@/lib/impact";

const SELECTABLE_TYPES: NodeType[] = ["block", "connector", "component", "net", "pin", "telemetry_field", "firmware_module", "pcb_constraint", "mechanical_constraint", "power_rail", "expert_feedback", "decision"];

export function ImpactScenarioBuilder({ index, onRun }: { index: GraphIndex; onRun: (s: ImpactScenario) => void }) {
  const [typeFilter, setTypeFilter] = useState<NodeType | "all">("all");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [scenarioType, setScenarioType] = useState<ScenarioType>("modify_artifact");
  const [summary, setSummary] = useState("");
  const [targetStage, setTargetStage] = useState<ImpactTargetStage>("expert_review");

  const candidates = useMemo(() => {
    const q = search.trim().toLowerCase();
    const types = typeFilter === "all" ? SELECTABLE_TYPES : [typeFilter];
    return types.flatMap((t) => index.nodesByType.get(t) ?? []).filter((n) => !q || `${n.label} ${n.title} ${n.sourceId}`.toLowerCase().includes(q)).slice(0, 200);
  }, [index, typeFilter, search]);

  const toggle = (id: string) => setSelected((prev) => { const n = new Set(prev); n.has(id) ? n.delete(id) : n.add(id); return n; });

  const run = () => {
    const ids = [...selected];
    if (ids.length === 0) return;
    const firstLabel = index.nodesById.get(ids[0])?.label ?? "artifact";
    onRun(newScenario({
      scenarioType,
      sourceNodeIds: ids,
      title: `${SCENARIO_TYPE_LABEL[scenarioType]}: ${firstLabel}${ids.length > 1 ? ` +${ids.length - 1}` : ""}`,
      description: summary,
      proposedChangeSummary: summary || `${SCENARIO_TYPE_LABEL[scenarioType]} on ${ids.length} artifact(s).`,
      targetStage,
    }));
  };

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
      <Card className="p-3">
        <h3 className="mb-2 text-sm font-semibold text-slate-700">1. Select source artifact(s)</h3>
        <div className="mb-2 flex items-center gap-2">
          <div className="flex flex-1 items-center gap-1.5 rounded-lg border border-greenhouse-100 px-2"><Search size={13} className="text-slate-400" /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search artifacts…" className="w-full bg-transparent py-1.5 text-sm outline-none" /></div>
          <div className="w-36"><Select value={typeFilter} onChange={(v) => setTypeFilter(v as NodeType | "all")} options={[{ value: "all", label: "All types" }, ...NODE_TYPES.filter((t) => SELECTABLE_TYPES.includes(t)).map((t) => ({ value: t, label: NODE_TYPE_LABEL[t] }))]} /></div>
        </div>
        <ul className="max-h-[420px] space-y-1 overflow-y-auto">
          {candidates.map((n) => (
            <li key={n.id}>
              <label className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-greenhouse-100 px-2 py-1 text-xs hover:bg-greenhouse-50">
                <input type="checkbox" className="accent-greenhouse-600" checked={selected.has(n.id)} onChange={() => toggle(n.id)} />
                <Badge tone={nodeTypeTone(n.nodeType)}>{NODE_TYPE_LABEL[n.nodeType]}</Badge>
                <span className="truncate font-medium text-slate-700">{n.label}</span>
              </label>
            </li>
          ))}
        </ul>
        <p className="mt-1 text-[11px] text-slate-400">{selected.size} selected</p>
      </Card>

      <Card className="p-3">
        <h3 className="mb-2 text-sm font-semibold text-slate-700">2. Describe the change</h3>
        <div className="space-y-2.5">
          <Field label="Change type"><Select value={scenarioType} onChange={(v) => setScenarioType(v as ScenarioType)} options={SCENARIO_TYPES.map((t) => ({ value: t, label: SCENARIO_TYPE_LABEL[t] }))} /></Field>
          <Field label="Proposed change"><TextArea rows={3} value={summary} onChange={(e) => setSummary(e.target.value)} placeholder="Describe the proposed hardware change…" /></Field>
          <Field label="Target stage"><Select value={targetStage} onChange={(v) => setTargetStage(v as ImpactTargetStage)} options={IMPACT_TARGET_STAGES.map((s) => ({ value: s, label: TARGET_STAGE_LABEL[s] }))} /></Field>
          <Button variant="primary" onClick={run} disabled={selected.size === 0}><Play size={14} /> Run impact analysis</Button>
        </div>
      </Card>
    </div>
  );
}
