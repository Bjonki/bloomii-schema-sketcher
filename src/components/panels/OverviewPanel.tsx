import { useMemo } from "react";
import { useProjectStore } from "@/store/useProjectStore";
import { summarizeValidation, validateProject } from "@/lib/validation";
import { Badge, PanelHeader, SectionCard } from "@/components/ui";

export function OverviewPanel() {
  const project = useProjectStore((s) => s.project);
  const setSection = useProjectStore((s) => s.setSection);
  const results = useMemo(() => validateProject(project), [project]);
  const counts = summarizeValidation(results);

  const active = project.blocks.filter((b) => b.status !== "excluded");
  const byStatus = (status: string) => project.blocks.filter((b) => b.status === status).length;

  return (
    <div>
      <PanelHeader title="Overview" description="A snapshot of the current Bloomii MVP architecture sketch." />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <SectionCard title="Product summary">
          <p className="text-sm leading-relaxed text-slate-600">{project.productContext}</p>
          <p className="mt-2 text-xs text-slate-400">{project.operatingEnvironment}</p>
        </SectionCard>

        <SectionCard title="Architecture summary">
          <div className="grid grid-cols-2 gap-3 text-sm">
            <Stat label="Blocks (active)" value={active.length} />
            <Stat label="Nets" value={project.nets.length} />
            <Stat label="Required" value={byStatus("required")} />
            <Stat label="Optional / deferred" value={byStatus("optional") + byStatus("deferred")} />
            <Stat label="BOM items" value={project.bom.length} />
            <Stat label="Test points" value={project.testPoints.length} />
          </div>
        </SectionCard>

        <SectionCard title="Validation status">
          <div className="flex flex-wrap gap-2">
            <Badge tone="red">{counts.critical} critical</Badge>
            <Badge tone="orange">{counts.error} error</Badge>
            <Badge tone="amber">{counts.warning} warning</Badge>
            <Badge tone="blue">{counts.info} info</Badge>
          </div>
          <button onClick={() => setSection("validation")} className="mt-3 text-xs font-medium text-greenhouse-700 hover:underline">
            View validation details →
          </button>
          {counts.critical + counts.error === 0 ? (
            <p className="mt-2 text-xs text-greenhouse-600">No blocking findings. Still requires expert review.</p>
          ) : (
            <p className="mt-2 text-xs text-red-600">Resolve critical + error findings before review.</p>
          )}
        </SectionCard>

        <SectionCard title="MVP exclusions">
          <div className="flex flex-wrap gap-1.5">
            {project.hardExclusions.map((x) => (
              <Badge key={x} tone="slate">
                {x}
              </Badge>
            ))}
          </div>
        </SectionCard>

        <SectionCard title="Next actions">
          <ol className="list-decimal space-y-1 pl-5 text-sm text-slate-600">
            <li>Review the Canvas and Blocks for completeness.</li>
            <li>Clear critical + error validation findings.</li>
            <li>Fill in BOM candidates and the pin map.</li>
            <li>Export the Review Pack and share with an electronics engineer.</li>
          </ol>
        </SectionCard>
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-lg border border-greenhouse-50 bg-greenhouse-50/40 p-2.5">
      <div className="text-lg font-bold text-greenhouse-800">{value}</div>
      <div className="text-[11px] text-slate-500">{label}</div>
    </div>
  );
}
