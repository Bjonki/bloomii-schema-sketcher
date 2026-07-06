import type { ReactNode } from "react";
import { CheckCircle2, CircleSlash, AlertTriangle, XCircle, HelpCircle } from "lucide-react";
import { Card } from "@/components/ui";
import type { CloudResourceState, CloudStatus } from "@/lib/cloud";

const STATE_META: Record<CloudResourceState, { label: string; className: string; icon: ReactNode }> = {
  ok: { label: "OK", className: "text-greenhouse-700 bg-greenhouse-50 border-greenhouse-200", icon: <CheckCircle2 size={15} /> },
  degraded: { label: "Degraded", className: "text-amber-700 bg-amber-50 border-amber-200", icon: <AlertTriangle size={15} /> },
  unconfigured: { label: "Not configured", className: "text-slate-500 bg-slate-50 border-slate-200", icon: <CircleSlash size={15} /> },
  error: { label: "Error", className: "text-red-700 bg-red-50 border-red-200", icon: <XCircle size={15} /> },
  unknown: { label: "Unknown", className: "text-slate-400 bg-slate-50 border-slate-200", icon: <HelpCircle size={15} /> },
};

function StateChip({ state }: { state: CloudResourceState }) {
  const meta = STATE_META[state];
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium ${meta.className}`}>
      {meta.icon}
      {meta.label}
    </span>
  );
}

/**
 * Presentational view of Azure resource states. Fully offline-safe: when
 * `status` is null it renders an offline placeholder rather than erroring.
 */
export function CloudStatusPanel({
  status,
  loading,
  offlineReason,
}: {
  status: CloudStatus | null;
  loading: boolean;
  offlineReason?: string;
}) {
  if (loading) {
    return (
      <Card className="p-4">
        <p className="text-sm text-slate-500">Checking cloud status…</p>
      </Card>
    );
  }

  if (!status) {
    return (
      <Card className="p-4">
        <div className="flex items-start gap-2">
          <CircleSlash size={18} className="mt-0.5 shrink-0 text-slate-400" />
          <div>
            <p className="text-sm font-medium text-slate-700">Cloud is offline</p>
            <p className="mt-0.5 text-xs text-slate-500">
              {offlineReason ?? "Enable cloud and set a backend URL to connect. The app works fully local-first without Azure."}
            </p>
          </div>
        </div>
      </Card>
    );
  }

  return (
    <Card className="p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-greenhouse-800">Azure connection</h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Environment <span className="font-medium">{status.environment}</span> · backend v{status.version} · auth{" "}
            <span className="font-medium">{status.authMode.replace("_", " ")}</span>
            {status.signedInUser ? ` · ${status.signedInUser}` : ""}
          </p>
        </div>
        <StateChip state={status.backend} />
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {status.components.map((c) => (
          <div key={c.key} className="flex items-start justify-between gap-2 rounded-lg border border-greenhouse-100 bg-white px-3 py-2">
            <div className="min-w-0">
              <p className="truncate text-xs font-medium text-slate-700">{c.label}</p>
              <p className="truncate text-[11px] text-slate-400">{c.detail}</p>
            </div>
            <StateChip state={c.state} />
          </div>
        ))}
      </div>

      {status.costGuardrail.enabled && (
        <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-800">
          Cost guardrail active
          {status.costGuardrail.dailyUsdLimit != null ? ` · daily limit $${status.costGuardrail.dailyUsdLimit}` : ""}
          {status.costGuardrail.warningOnly ? " · warning only" : " · enforced"}
        </div>
      )}
    </Card>
  );
}
