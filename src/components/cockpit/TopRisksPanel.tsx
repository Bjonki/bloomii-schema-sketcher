import { ShieldAlert } from "lucide-react";
import { Badge, Card } from "@/components/ui";
import type { CockpitTopRisk } from "@/lib/cockpit";

function tone(severity: string) {
  return severity === "critical" || severity === "high" ? "red" : severity === "medium" ? "amber" : "slate";
}

export function TopRisksPanel({ risks }: { risks: CockpitTopRisk[] }) {
  return (
    <Card className="p-4">
      <h3 className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-slate-700">
        <ShieldAlert size={15} className="text-orange-600" /> Top risks (FMEA + risk register)
      </h3>
      {risks.length === 0 ? (
        <p className="text-xs text-slate-400">No risks recorded.</p>
      ) : (
        <ul className="space-y-1">
          {risks.map((r) => (
            <li key={`${r.source}_${r.id}`} className="flex items-center justify-between gap-2 text-xs text-slate-600">
              <span><span className="text-slate-400">[{r.source}]</span> {r.title}</span>
              <Badge tone={tone(r.severity)}>{r.severity}</Badge>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
