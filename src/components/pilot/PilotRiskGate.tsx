import { CircleCheck, CircleAlert, CircleStop, Lock } from "lucide-react";
import { useProjectStore } from "@/store/useProjectStore";
import type { RiskGate, RiskGateStatus } from "@/lib/pilot";
import { GATE_STATUS_LABEL } from "@/lib/pilot";
import { Badge, Select, type Tone } from "@/components/ui";

const STATUS_TONE: Record<RiskGateStatus, Tone> = { go: "green", caution: "amber", stop: "red" };
const STATUS_OPTIONS = (["go", "caution", "stop"] as RiskGateStatus[]).map((s) => ({ value: s, label: GATE_STATUS_LABEL[s] }));

function StatusIcon({ status }: { status: RiskGateStatus }) {
  if (status === "go") return <CircleCheck size={16} className="text-greenhouse-600" />;
  if (status === "caution") return <CircleAlert size={16} className="text-amber-500" />;
  return <CircleStop size={16} className="text-red-600" />;
}

/** Stop / caution / go risk gates. Auto gates are read-only; manual are editable. */
export function PilotRiskGate({ gates }: { gates: RiskGate[] }) {
  const setStatus = useProjectStore((s) => s.setRiskGateStatus);
  const stop = gates.filter((g) => g.category === "stop");
  const caution = gates.filter((g) => g.category === "caution");

  const Group = ({ title, items }: { title: string; items: RiskGate[] }) => (
    <div>
      <h3 className="mb-2 text-sm font-semibold text-slate-700">{title}</h3>
      <div className="space-y-1.5">
        {items.map((g) => (
          <div key={g.id} className="flex items-center gap-2.5 rounded-lg border border-greenhouse-100 bg-white px-3 py-2 shadow-card">
            <StatusIcon status={g.status} />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-sm font-medium text-slate-700">{g.title}</span>
                {g.auto && <Badge tone="slate"><Lock size={10} /> auto</Badge>}
              </div>
            </div>
            {g.auto ? (
              <Badge tone={STATUS_TONE[g.status]}>{GATE_STATUS_LABEL[g.status]}</Badge>
            ) : (
              <div className="w-28">
                <Select value={g.status} onChange={(v) => setStatus(g.id, v as RiskGateStatus)} options={STATUS_OPTIONS} />
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );

  return (
    <div className="space-y-4">
      <Group title="Stop gates (must all be Go before manufacture)" items={stop} />
      <Group title="Caution gates (proceed with eyes open)" items={caution} />
    </div>
  );
}
