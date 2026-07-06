import { useMemo } from "react";
import { CheckCircle2, XCircle, TriangleAlert, Gauge } from "lucide-react";
import { useProjectStore } from "@/store/useProjectStore";
import { computeEdaReadiness } from "@/lib/eda";
import { Card, PanelHeader } from "@/components/ui";

function ReadyRow({ label, ok, hint }: { label: string; ok: boolean; hint?: string }) {
  return (
    <div className="flex items-start gap-2.5 rounded-lg border border-greenhouse-100 bg-white px-3 py-2">
      {ok ? (
        <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-greenhouse-600" />
      ) : (
        <XCircle size={16} className="mt-0.5 shrink-0 text-orange-500" />
      )}
      <div className="min-w-0">
        <div className="text-sm font-medium text-slate-700">{label}</div>
        {hint && <div className="text-[11px] text-slate-400">{hint}</div>}
      </div>
    </div>
  );
}

function CompletenessBar({ value }: { value: number }) {
  const tone = value >= 60 ? "bg-greenhouse-500" : value >= 40 ? "bg-amber-500" : "bg-orange-500";
  return (
    <div className="rounded-lg border border-greenhouse-100 bg-white p-3">
      <div className="mb-1.5 flex items-center justify-between">
        <span className="flex items-center gap-1.5 text-sm font-medium text-slate-700">
          <Gauge size={15} /> Mapping completeness
        </span>
        <span className="text-sm font-semibold text-slate-700">{value}%</span>
      </div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
        <div className={`h-full ${tone}`} style={{ width: `${value}%` }} />
      </div>
      <p className="mt-1.5 text-[11px] text-slate-400">Share of components mapped at medium confidence or above.</p>
    </div>
  );
}

/** EDA export readiness — SKiDL / KiCad scaffold / experimental gates + warnings. */
export function EdaReadinessPanel({ embedded = false }: { embedded?: boolean }) {
  const project = useProjectStore((s) => s.project);
  const mappings = useProjectStore((s) => s.edaMappings);
  const readiness = useMemo(() => computeEdaReadiness(project, mappings), [project, mappings]);

  const body = (
    <div className="space-y-3">
      <CompletenessBar value={readiness.mappingCompleteness} />

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <ReadyRow label="SKiDL Draft Readiness" ok={readiness.skidlReady} hint={readiness.skidlReady ? "Blocks, rails and pin map present" : "Needs blocks + power rails + pin map"} />
        <ReadyRow label="KiCad Scaffold Readiness" ok={readiness.kicadScaffoldReady} hint={readiness.kicadScaffoldReady ? "Scaffold is coherent" : "Needs pin map, test points, no critical issues"} />
        <ReadyRow label="KiCad Schematic Readiness" ok={readiness.experimentalKicadReady} hint={readiness.experimentalKicadReady ? "Mappings confident enough" : "Experimental export not recommended yet"} />
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
        <ReadyRow label="Required blocks present" ok={readiness.hasRequiredBlocks} />
        <ReadyRow label="Critical components mapped" ok={readiness.hasMappedCriticalComponents} />
        <ReadyRow label="Pin map complete" ok={readiness.hasPinMap} />
        <ReadyRow label="Power rails defined" ok={readiness.hasPowerRails} />
        <ReadyRow label="Test points defined" ok={readiness.hasTestPoints} />
        <ReadyRow label="No excluded MVP features" ok={readiness.hasNoExcludedFeatures} />
      </div>

      <div className="rounded-lg border border-amber-200 bg-amber-50 p-3">
        <div className="mb-1.5 flex items-center gap-1.5 text-sm font-semibold text-amber-800">
          <TriangleAlert size={15} /> Critical warnings
        </div>
        <ul className="list-disc space-y-0.5 pl-5 text-xs text-amber-800">
          {readiness.warnings.map((w, i) => (
            <li key={i}>{w}</li>
          ))}
        </ul>
      </div>
    </div>
  );

  if (embedded) return <Card className="p-4">{body}</Card>;

  return (
    <div>
      <PanelHeader
        title="EDA Readiness"
        description="Advisory readiness gates for the SKiDL and KiCad handoff flows. These never block export — they warn."
      />
      {body}
    </div>
  );
}
