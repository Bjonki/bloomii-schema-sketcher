import { Waypoints } from "lucide-react";
import { Card, SectionCard, Badge } from "@/components/ui";
import type { FeedbackClassificationOutput, LinkTargetType } from "@/lib/feedbackDocs";

const TARGET_LABELS: Record<LinkTargetType, string> = {
  requirement: "Requirements",
  block: "Blocks",
  component: "Components",
  net: "Nets",
  pcb_constraint: "PCB constraints",
  firmware: "Firmware",
  test: "Tests",
  fmea: "FMEA",
};

/**
 * Aggregates suggested graph links across all segments so the user can see how
 * the feedback maps onto the project graph before importing.
 */
export function FeedbackLinkingPanel({ output }: { output: FeedbackClassificationOutput }) {
  const grouped = new Map<LinkTargetType, Map<string, number>>();
  for (const seg of output.feedbackItems) {
    for (const lk of seg.suggestedLinks) {
      const byName = grouped.get(lk.targetType) ?? new Map<string, number>();
      byName.set(lk.targetName, (byName.get(lk.targetName) ?? 0) + 1);
      grouped.set(lk.targetType, byName);
    }
  }

  const total = [...grouped.values()].reduce((sum, m) => sum + m.size, 0);

  return (
    <SectionCard title="Graph links" description="How the imported feedback maps onto project requirements, blocks, components and constraints.">
      {total === 0 ? (
        <p className="text-sm text-slate-500">No graph links detected. Feedback will still import as standalone items.</p>
      ) : (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {[...grouped.entries()].map(([type, names]) => (
            <Card key={type} className="p-3">
              <p className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-greenhouse-800">
                <Waypoints size={13} /> {TARGET_LABELS[type]}
              </p>
              <div className="flex flex-wrap gap-1">
                {[...names.entries()].map(([name, count]) => (
                  <Badge key={name} tone="blue">{name}{count > 1 ? ` ×${count}` : ""}</Badge>
                ))}
              </div>
            </Card>
          ))}
        </div>
      )}
    </SectionCard>
  );
}
