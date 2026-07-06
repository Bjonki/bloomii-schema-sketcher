import { useState } from "react";
import { ExternalLink, Copy, Check } from "lucide-react";
import { useProjectStore, type Section } from "@/store/useProjectStore";
import { Badge, Button, Card } from "@/components/ui";
import { copyToClipboard } from "@/lib/export";
import {
  HEALTH_SEVERITY_TONE,
  NODE_TYPE_LABEL,
  nodeTypeTone,
  type GraphHealthIssue,
  type GraphIndex,
  type HealthSeverity,
} from "@/lib/graph";

const MODULE_SECTION: Record<string, Section> = {
  traceability: "traceability",
  testing: "testPlan",
  fmea: "fmea",
  architecture: "blocks",
  bom: "componentMapping",
  telemetry: "telemetryContract",
  firmware: "firmware",
  expertReview: "expertReview",
  revisions: "revisions",
  pilot: "pilotPack",
  mechanical: "mechanical",
  pcb: "pcbConstraints",
  sensorQuality: "sensorQuality",
  compliance: "compliance",
  decisions: "decisions",
  risks: "validation",
  export: "export",
};

const ORDER: HealthSeverity[] = ["critical", "error", "warning", "info"];

export function GraphHealthPanel({
  healthIssues,
  index,
  onSelect,
}: {
  healthIssues: GraphHealthIssue[];
  index: GraphIndex;
  onSelect: (id: string) => void;
}) {
  const setSection = useProjectStore((s) => s.setSection);
  const [accepted, setAccepted] = useState<Set<string>>(new Set());
  const [msg, setMsg] = useState("");

  const accept = (id: string) => setAccepted((prev) => new Set(prev).add(id));
  const active = healthIssues.filter((i) => !accepted.has(i.id));

  return (
    <div className="space-y-4">
      <p className="text-xs text-slate-500">Relationship-driven health issues. Actions are non-destructive — they navigate to the source module or copy a suggestion. The graph does not edit your project.</p>
      {msg && <p className="text-xs text-greenhouse-700">{msg}</p>}
      {active.length === 0 && <Card className="p-6"><p className="text-center text-sm text-greenhouse-600">No open graph health issues.</p></Card>}

      {ORDER.map((sev) => {
        const items = active.filter((i) => i.severity === sev);
        if (items.length === 0) return null;
        return (
          <div key={sev}>
            <h3 className="mb-1.5 flex items-center gap-1.5 text-sm font-semibold text-slate-700">
              <Badge tone={HEALTH_SEVERITY_TONE[sev]}>{sev}</Badge> {items.length} issue(s)
            </h3>
            <div className="space-y-2">
              {items.map((i) => (
                <Card key={i.id} className="p-3">
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-sm font-medium text-slate-800">{i.title}</span>
                    <span className="font-mono text-[10px] text-slate-400">{i.ruleId}</span>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-600">{i.description}</p>
                  <p className="mt-1 text-[11px] text-greenhouse-700">Suggested: {i.recommendation}</p>
                  {i.nodeIds.length > 0 && (
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {i.nodeIds.slice(0, 8).map((id) => {
                        const n = index.nodesById.get(id);
                        if (!n) return null;
                        return <button key={id} onClick={() => onSelect(id)} className="inline-flex items-center gap-1 rounded-full border border-greenhouse-100 px-1.5 py-0.5 text-[10px] hover:bg-greenhouse-50"><Badge tone={nodeTypeTone(n.nodeType)}>{NODE_TYPE_LABEL[n.nodeType]}</Badge>{n.label}</button>;
                      })}
                    </div>
                  )}
                  <div className="mt-2 flex flex-wrap gap-2">
                    <Button onClick={() => setSection(MODULE_SECTION[i.relatedModule] ?? "cockpit")}><ExternalLink size={12} /> Open {i.relatedModule}</Button>
                    <Button onClick={() => { copyToClipboard(`${i.title}: ${i.recommendation}`); setMsg("Suggestion copied to clipboard."); }}><Copy size={12} /> Copy suggestion</Button>
                    <Button onClick={() => accept(i.id)}><Check size={12} /> Accept (session)</Button>
                  </div>
                </Card>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}
