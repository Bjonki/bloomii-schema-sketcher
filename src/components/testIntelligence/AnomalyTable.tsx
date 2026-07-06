import { Badge, type Tone } from "@/components/ui";
import { ANOMALY_TYPE_LABELS, type Anomaly, type Severity } from "@/lib/testIntelligence";

const SEV_TONE: Record<Severity, Tone> = { info: "slate", warning: "amber", error: "orange", critical: "red" };

/** Table of detected anomalies (deterministic). */
export function AnomalyTable({ anomalies }: { anomalies: Anomaly[] }) {
  if (anomalies.length === 0) {
    return <p className="text-sm text-greenhouse-700">No anomalies detected in this dataset.</p>;
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-xs">
        <thead>
          <tr className="border-b border-greenhouse-100 text-slate-500">
            <th className="py-1.5 pr-3">Severity</th>
            <th className="py-1.5 pr-3">Type</th>
            <th className="py-1.5 pr-3">Signal</th>
            <th className="py-1.5 pr-3">Index</th>
            <th className="py-1.5 pr-3">Value</th>
            <th className="py-1.5 pr-3">Message</th>
          </tr>
        </thead>
        <tbody>
          {anomalies.map((a) => (
            <tr key={a.id} className="border-b border-greenhouse-50">
              <td className="py-2 pr-3"><Badge tone={SEV_TONE[a.severity]}>{a.severity}</Badge></td>
              <td className="py-2 pr-3 text-slate-600">{ANOMALY_TYPE_LABELS[a.anomalyType]}</td>
              <td className="py-2 pr-3 text-slate-500">{a.signalName}</td>
              <td className="py-2 pr-3 tabular-nums text-slate-400">{a.index ?? "—"}</td>
              <td className="py-2 pr-3 tabular-nums text-slate-600">{a.value ?? "—"}</td>
              <td className="py-2 pr-3 text-slate-700">{a.message}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
