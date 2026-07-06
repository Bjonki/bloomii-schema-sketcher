import { Play } from "lucide-react";
import { Badge, Button, Card } from "@/components/ui";
import { SCENARIO_TYPE_LABEL, TARGET_STAGE_LABEL, type ImpactScenario } from "@/lib/impact";

export function ChangeSimulationPanel({ scenarios, onRun }: { scenarios: ImpactScenario[]; onRun: (s: ImpactScenario) => void }) {
  return (
    <div className="space-y-2">
      <p className="text-xs text-slate-500">Common Bloomii change scenarios. Run one to see what it would affect. Nothing is applied — analysis only.</p>
      <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
        {scenarios.map((s) => (
          <Card key={s.id} className="flex items-start justify-between gap-3 p-3">
            <div>
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge tone="blue">{SCENARIO_TYPE_LABEL[s.scenarioType]}</Badge>
                <Badge tone="slate">{TARGET_STAGE_LABEL[s.targetStage]}</Badge>
              </div>
              <div className="mt-1 text-sm font-medium text-slate-800">{s.title}</div>
              <div className="text-[11px] text-slate-500">{s.proposedChangeSummary}</div>
              <div className="mt-0.5 text-[10px] text-slate-400">{s.sourceNodeIds.length} source node(s)</div>
            </div>
            <Button variant="primary" onClick={() => onRun(s)}><Play size={13} /> Run</Button>
          </Card>
        ))}
      </div>
    </div>
  );
}
