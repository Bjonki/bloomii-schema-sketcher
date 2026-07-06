import { FileWarning } from "lucide-react";
import { Badge, Card } from "@/components/ui";
import { SEVERITY_TONE, STALE_ACTION_LABEL, type StaleArtifact } from "@/lib/impact";

export function StaleArtifactPanel({ stale }: { stale: StaleArtifact[] }) {
  return (
    <div className="space-y-2">
      <p className="text-xs text-slate-500">Generated/export artifacts that may be stale after design changes. Regenerate before sharing or manufacturing.</p>
      {stale.length === 0 ? (
        <Card className="p-6"><p className="text-center text-sm text-greenhouse-600">No stale artifacts detected for the current state.</p></Card>
      ) : (
        <div className="space-y-1.5">
          {stale.map((s) => (
            <Card key={s.id} className="flex items-start justify-between gap-3 p-3">
              <div className="flex items-start gap-2">
                <FileWarning size={15} className="mt-0.5 shrink-0 text-amber-600" />
                <div>
                  <div className="text-sm font-medium text-slate-800">{s.title}</div>
                  <div className="text-[11px] text-slate-500">{s.staleReason}</div>
                  <div className="text-[10px] text-slate-400">Current revision: {s.currentRevisionId}</div>
                </div>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1">
                <Badge tone={SEVERITY_TONE[s.severity]}>{s.severity}</Badge>
                <Badge tone="amber">{STALE_ACTION_LABEL[s.recommendedAction]}</Badge>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
