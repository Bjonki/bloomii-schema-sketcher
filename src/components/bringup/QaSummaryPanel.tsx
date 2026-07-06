import { useProjectStore } from "@/store/useProjectStore";
import { Badge, Card } from "@/components/ui";
import {
  CHECKLIST_CATEGORY_LABEL,
  ISSUE_SEVERITY_TONE,
  QA_STATUSES,
  QA_STATUS_LABEL,
  QA_STATUS_TONE,
  summarizeQa,
  type ChecklistCategory,
} from "@/lib/bringup";

function Stat({ label, value, tone = "text-greenhouse-800" }: { label: string; value: number | string; tone?: string }) {
  return (
    <Card className="p-3">
      <div className={`text-2xl font-bold ${tone}`}>{value}</div>
      <div className="text-[11px] uppercase tracking-wide text-slate-500">{label}</div>
    </Card>
  );
}

export function QaSummaryPanel() {
  const devices = useProjectStore((s) => s.prototypeDevices);
  const runs = useProjectStore((s) => s.bringupRuns);
  const issues = useProjectStore((s) => s.bringupIssues);
  const qa = summarizeQa(devices, runs, issues);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        <Stat label="Devices" value={qa.totalDevices} />
        <Stat label="Greenhouse-ready" value={qa.greenhouseReadyCount} />
        <Stat label="Pilot-ready" value={qa.pilotReadyCount} />
        <Stat label="Unresolved critical" value={qa.unresolvedCritical.length} tone={qa.unresolvedCritical.length > 0 ? "text-red-600" : "text-greenhouse-800"} />
      </div>

      <Card className="p-3">
        <h3 className="mb-2 text-sm font-semibold text-slate-700">QA status</h3>
        <div className="flex flex-wrap gap-2">
          {QA_STATUSES.map((s) => (
            <span key={s} className="inline-flex items-center gap-1.5 rounded-full border border-greenhouse-100 px-2 py-0.5 text-xs">
              <Badge tone={QA_STATUS_TONE[s]}>{QA_STATUS_LABEL[s]}</Badge>
              <span className="font-semibold text-slate-700">{qa.byQa[s]}</span>
            </span>
          ))}
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Card className="p-3">
          <h3 className="mb-2 text-sm font-semibold text-slate-700">Failed / blocked devices ({qa.failedDevices.length})</h3>
          {qa.failedDevices.length === 0 ? <p className="text-xs text-slate-400">None.</p> : (
            <ul className="space-y-1">
              {qa.failedDevices.map((d) => (
                <li key={d.id} className="flex items-center justify-between text-xs">
                  <span className="font-mono text-slate-600">{d.deviceId}</span>
                  <Badge tone={QA_STATUS_TONE[d.qaStatus]}>{QA_STATUS_LABEL[d.qaStatus]}</Badge>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="p-3">
          <h3 className="mb-2 text-sm font-semibold text-slate-700">Issues by category</h3>
          {qa.issueByCategory.length === 0 ? <p className="text-xs text-slate-400">No issues logged.</p> : (
            <ul className="space-y-1">
              {qa.issueByCategory.map((c) => (
                <li key={c.category} className="flex items-center justify-between text-xs">
                  <span className="text-slate-600">{CHECKLIST_CATEGORY_LABEL[c.category as ChecklistCategory] ?? c.category}</span>
                  <span className="font-semibold text-slate-700">{c.count}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {qa.unresolvedCritical.length > 0 && (
        <Card className="border-red-200 bg-red-50 p-3">
          <h3 className="mb-2 text-sm font-semibold text-red-700">Unresolved critical issues</h3>
          <ul className="space-y-1">
            {qa.unresolvedCritical.map((i) => (
              <li key={i.id} className="flex items-center gap-2 text-xs">
                <Badge tone={ISSUE_SEVERITY_TONE[i.severity]}>{i.severity}</Badge>
                <span className="font-mono text-slate-500">{i.issueCode}</span>
                <span className="text-slate-700">{i.title}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
