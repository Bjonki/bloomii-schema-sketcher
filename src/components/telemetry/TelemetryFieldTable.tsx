import type { TelemetryField } from "@/lib/telemetry";
import { Badge, Th } from "@/components/ui";

/** Read-only table of telemetry fields with usage badges. */
export function TelemetryFieldTable({ title, fields }: { title: string; fields: TelemetryField[] }) {
  if (fields.length === 0) return null;
  return (
    <div className="mb-5">
      <h3 className="mb-2 text-sm font-semibold text-slate-700">{title}</h3>
      <div className="overflow-x-auto rounded-xl border border-greenhouse-100 bg-white shadow-card">
        <table className="w-full min-w-[720px] border-collapse text-sm">
          <thead>
            <tr className="border-b border-greenhouse-100">
              <Th>Field</Th>
              <Th>Type</Th>
              <Th>Req</Th>
              <Th>Null</Th>
              <Th>Source</Th>
              <Th>Allowed</Th>
              <Th>Used for</Th>
            </tr>
          </thead>
          <tbody>
            {fields.map((f) => (
              <tr key={f.name} className="border-b border-greenhouse-50 last:border-0 align-top">
                <td className="py-2 pr-3">
                  <span className="font-mono text-xs text-slate-700">{f.name}</span>
                  {f.description && <div className="mt-0.5 max-w-xs text-[11px] text-slate-400">{f.description}</div>}
                </td>
                <td className="py-2 pr-3 text-xs text-slate-600">
                  {f.type}
                  {f.unit ? ` (${f.unit})` : ""}
                </td>
                <td className="py-2 pr-3">{f.required ? <Badge tone="green">yes</Badge> : <Badge tone="slate">no</Badge>}</td>
                <td className="py-2 pr-3 text-xs text-slate-500">{f.nullable ? "yes" : "no"}</td>
                <td className="py-2 pr-3 text-xs text-slate-500">{f.source}</td>
                <td className="py-2 pr-3 text-[11px] text-slate-500">{f.allowedValues ? f.allowedValues.join(" / ") : "—"}</td>
                <td className="py-2 pr-3">
                  <div className="flex flex-wrap gap-1">
                    {f.usedForAlerts && <Badge tone="orange">alert</Badge>}
                    {f.usedForRecommendations && <Badge tone="blue">rec</Badge>}
                    {f.storageIndexRecommended && <Badge tone="violet">index</Badge>}
                    {f.future && <Badge tone="slate">future</Badge>}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
