import type { TelemetryContract } from "@/lib/telemetry";
import { Badge, Card, type Tone } from "@/components/ui";

const SEVERITY_TONE: Record<string, Tone> = { info: "blue", warning: "amber", critical: "red" };

/** Alert input → telemetry field mapping. */
export function AlertRulePreview({ contract }: { contract: TelemetryContract }) {
  return (
    <div className="space-y-4">
      <Card className="p-4">
        <h3 className="mb-3 text-sm font-semibold text-slate-700">Alert inputs → fields</h3>
        <div className="space-y-2">
          {contract.alertInputs.map((a) => (
            <div key={a.id} className="rounded-lg border border-greenhouse-100 p-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold text-slate-700">{a.name}</span>
                <Badge tone={SEVERITY_TONE[a.severityHint]}>{a.severityHint}</Badge>
              </div>
              <p className="mt-0.5 text-xs text-slate-500">{a.description}</p>
              <div className="mt-1.5 flex flex-wrap gap-1">
                {a.fields.map((f) => (
                  <code key={f} className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-600">
                    {f}
                  </code>
                ))}
              </div>
            </div>
          ))}
        </div>
      </Card>

      <Card className="p-4">
        <h3 className="mb-3 text-sm font-semibold text-slate-700">Freshness rules</h3>
        <table className="w-full text-sm">
          <tbody>
            {contract.freshnessRules.map((r) => (
              <tr key={r.state} className="border-b border-greenhouse-50 last:border-0">
                <td className="py-1.5 pr-3">
                  <Badge tone={r.state === "offline" || r.state === "no_data" ? "red" : r.state === "stale" ? "orange" : r.state === "delayed" ? "amber" : "green"}>{r.label}</Badge>
                </td>
                <td className="py-1.5 pr-3 font-mono text-xs text-slate-500">
                  {r.state === "no_data" ? "n/a" : `${r.minMinutes ?? 0}${r.maxMinutes !== null ? `–${r.maxMinutes}` : "+"} min`}
                </td>
                <td className="py-1.5 text-xs text-slate-600">{r.description}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-2 text-[11px] text-slate-400">Freshness is computed from <code className="font-mono">received_at</code>, never <code className="font-mono">recorded_at</code> — this keeps stale data from appearing current.</p>
      </Card>
    </div>
  );
}
