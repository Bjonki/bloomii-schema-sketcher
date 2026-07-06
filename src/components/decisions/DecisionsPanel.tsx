import { useState } from "react";
import { Sparkles } from "lucide-react";
import { useProjectStore } from "@/store/useProjectStore";
import { PanelHeader } from "@/components/ui";
import { ReadinessScore } from "./ReadinessScore";
import { DecisionCard } from "./DecisionCard";
import type { Decision } from "@/types/schema";

type Filter = "all" | "recommended_now" | "test_soon" | "defer" | "avoid_for_now" | "open" | "high_risk";

const FILTERS: { id: Filter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "recommended_now", label: "Recommended now" },
  { id: "test_soon", label: "Test soon" },
  { id: "defer", label: "Defer" },
  { id: "avoid_for_now", label: "Avoid for now" },
  { id: "open", label: "Open decisions" },
  { id: "high_risk", label: "High-risk" },
];

function matches(d: Decision, f: Filter): boolean {
  if (f === "all") return true;
  if (f === "high_risk") return d.riskLevel === "high" || d.riskLevel === "critical";
  if (f === "open") return d.status === "open";
  return d.status === f;
}

export function DecisionsPanel() {
  const project = useProjectStore((s) => s.project);
  const setSection = useProjectStore((s) => s.setSection);
  const requestCopilotIntent = useProjectStore((s) => s.requestCopilotIntent);
  const [filter, setFilter] = useState<Filter>("all");

  const decisions = project.decisions.filter((d) => matches(d, filter));

  return (
    <div>
      <PanelHeader
        title="Decisions"
        description="Bloomii's hardware strategy layer: what belongs in PCB Rev 0.1, what to test separately, what to defer, and what to explicitly avoid."
        actions={
          <button
            onClick={() => { requestCopilotIntent("decisions_blocking"); setSection("copilot"); }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-greenhouse-100 bg-white px-2.5 py-1.5 text-xs font-medium text-greenhouse-700 hover:bg-greenhouse-50"
          >
            <Sparkles size={14} /> Ask Copilot what's blocking Rev 0.1
          </button>
        }
      />

      <div className="space-y-4">
        <ReadinessScore />

        <div className="flex flex-wrap gap-1.5">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              onClick={() => setFilter(f.id)}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                filter === f.id ? "bg-greenhouse-600 text-white" : "border border-greenhouse-100 bg-white text-slate-600 hover:bg-greenhouse-50"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        {decisions.length === 0 ? (
          <p className="text-sm text-slate-400">No decisions match this filter.</p>
        ) : (
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {decisions.map((d) => (
              <DecisionCard key={d.id} decision={d} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
