import { useState } from "react";
import { Copy, Check } from "lucide-react";
import type { TelemetryContract } from "@/lib/telemetry";
import { exportExamplePayloadJson } from "@/lib/telemetry";
import { copyToClipboard } from "@/lib/export";
import { Card } from "@/components/ui";

/** Example payload JSON + API endpoint preview. */
export function TelemetryPayloadPreview({ contract }: { contract: TelemetryContract }) {
  const [copied, setCopied] = useState(false);
  const json = exportExamplePayloadJson(contract);
  const ep = contract.apiEndpointDraft;

  const copy = async () => {
    if (await copyToClipboard(json)) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <Card className="flex flex-col overflow-hidden">
        <div className="flex items-center justify-between border-b border-greenhouse-100 px-3 py-2">
          <span className="text-sm font-semibold text-slate-700">Example payload</span>
          <button onClick={copy} className="inline-flex items-center gap-1 rounded-md border border-greenhouse-100 bg-white px-2 py-1 text-xs font-medium text-greenhouse-700 hover:bg-greenhouse-50">
            {copied ? <Check size={12} /> : <Copy size={12} />} {copied ? "Copied" : "Copy"}
          </button>
        </div>
        <pre className="max-h-[60vh] overflow-auto bg-slate-900 p-3 text-[11px] leading-relaxed text-slate-100">
          <code>{json}</code>
        </pre>
      </Card>

      <Card className="p-4">
        <h3 className="mb-2 text-sm font-semibold text-slate-700">API endpoint</h3>
        <code className="block rounded-md bg-slate-100 px-2 py-1 font-mono text-xs text-slate-700">
          {ep.method} {ep.path}
        </code>
        <div className="mt-3 text-[11px] font-semibold uppercase tracking-wide text-slate-400">Headers</div>
        <ul className="mt-0.5 list-disc space-y-0.5 pl-5 text-xs text-slate-600">
          {ep.headers.map((h, i) => (
            <li key={i} className="font-mono">{h}</li>
          ))}
        </ul>
        <div className="mt-3 text-[11px] font-semibold uppercase tracking-wide text-slate-400">Responses</div>
        <ul className="mt-0.5 space-y-0.5 text-xs text-slate-600">
          {ep.responses.map((r) => (
            <li key={r.code}>
              <span className="font-mono font-semibold text-slate-700">{r.code}</span> — {r.meaning}
            </li>
          ))}
        </ul>
        <div className="mt-3 text-[11px] font-semibold uppercase tracking-wide text-slate-400">Backend-generated fields</div>
        <p className="mt-0.5 text-xs text-slate-600">{ep.backendFields.join(", ")}</p>
      </Card>
    </div>
  );
}
