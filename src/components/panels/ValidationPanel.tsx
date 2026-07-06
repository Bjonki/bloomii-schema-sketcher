import { useMemo } from "react";
import { useProjectStore } from "@/store/useProjectStore";
import { summarizeValidation, validateProject } from "@/lib/validation";
import { Badge, PanelHeader, SectionCard, SeverityDot } from "@/components/ui";
import type { ValidationSeverity } from "@/types/schema";

const GROUPS: { severity: ValidationSeverity; label: string }[] = [
  { severity: "critical", label: "Critical" },
  { severity: "error", label: "Errors" },
  { severity: "warning", label: "Warnings" },
  { severity: "info", label: "Info" },
];

export function ValidationPanel() {
  const project = useProjectStore((s) => s.project);
  const selectBlock = useProjectStore((s) => s.selectBlock);
  const setSection = useProjectStore((s) => s.setSection);
  const results = useMemo(() => validateProject(project), [project]);
  const counts = summarizeValidation(results);

  const jumpTo = (blockIds: string[]) => {
    if (blockIds.length === 0) return;
    selectBlock(blockIds[0]);
    setSection("canvas");
  };

  return (
    <div>
      <PanelHeader
        title="Validation"
        description="Heuristic checks for electrical correctness and MVP scope. Not a substitute for a qualified engineer."
        actions={
          <div className="flex gap-2">
            <Badge tone="red">{counts.critical} critical</Badge>
            <Badge tone="orange">{counts.error} error</Badge>
            <Badge tone="amber">{counts.warning} warning</Badge>
            <Badge tone="blue">{counts.info} info</Badge>
          </div>
        }
      />
      <div className="space-y-4">
        {GROUPS.map((g) => {
          const items = results.filter((r) => r.severity === g.severity);
          if (items.length === 0) return null;
          return (
            <SectionCard key={g.severity} title={`${g.label} (${items.length})`}>
              <ul className="space-y-2">
                {items.map((r) => (
                  <li key={r.id} className="rounded-lg border border-greenhouse-50 bg-greenhouse-50/40 p-3">
                    <div className="flex items-start gap-2">
                      <span className="mt-1">
                        <SeverityDot severity={r.severity} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-slate-700">{r.title}</p>
                        <p className="text-sm text-slate-600">{r.message}</p>
                        <p className="mt-0.5 text-xs text-slate-500">Recommendation: {r.recommendation}</p>
                        {r.relatedBlockIds.length > 0 && (
                          <button onClick={() => jumpTo(r.relatedBlockIds)} className="mt-1 text-xs font-medium text-greenhouse-700 hover:underline">
                            Highlight on canvas →
                          </button>
                        )}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            </SectionCard>
          );
        })}
        {results.length === 0 && (
          <SectionCard>
            <p className="text-sm text-greenhouse-600">No automated findings — the design still requires expert review.</p>
          </SectionCard>
        )}
      </div>
    </div>
  );
}
