import { useProjectStore } from "@/store/useProjectStore";
import { ZONE_LABEL } from "@/lib/layout";
import { Badge, PanelHeader, SectionCard } from "@/components/ui";
import type { SignalClass, Zone } from "@/types/schema";

export function ArchitecturePanel() {
  const project = useProjectStore((s) => s.project);
  const name = (id: string) => project.blocks.find((b) => b.id === id)?.name ?? id;

  const signalCounts = project.nets.reduce<Record<string, number>>((acc, n) => {
    acc[n.signalClass] = (acc[n.signalClass] ?? 0) + 1;
    return acc;
  }, {});

  const zoneCounts = project.blocks
    .filter((b) => b.status !== "excluded")
    .reduce<Record<string, number>>((acc, b) => {
      acc[b.zone] = (acc[b.zone] ?? 0) + 1;
      return acc;
    }, {});

  // Dependency summary: blocks feeding the MCU.
  const mcuInputs = project.nets.filter((n) => n.targetBlockIds.includes("esp32")).map((n) => `${name(n.sourceBlockId)} → ${n.name}`);

  return (
    <div>
      <PanelHeader title="Architecture" description="Power tree, signals, zones and block dependencies." />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <SectionCard title="Power tree">
          <ul className="space-y-2 text-sm">
            {project.powerRails.map((r) => (
              <li key={r.id} className="rounded-lg border border-greenhouse-50 p-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-medium text-slate-700">{r.name}</span>
                  <Badge tone="amber">{r.voltage}</Badge>
                </div>
                <div className="mt-1 text-xs text-slate-500">
                  {name(r.sourceBlockId)} → {r.consumers.map(name).join(", ")}
                </div>
              </li>
            ))}
          </ul>
        </SectionCard>

        <SectionCard title="Signal summary">
          <div className="flex flex-wrap gap-2">
            {(Object.keys(signalCounts) as SignalClass[]).map((sc) => (
              <Badge key={sc} tone="blue">
                {sc}: {signalCounts[sc]}
              </Badge>
            ))}
          </div>
        </SectionCard>

        <SectionCard title="Zone summary">
          <ul className="space-y-1 text-sm text-slate-600">
            {(Object.keys(zoneCounts) as Zone[]).map((z) => (
              <li key={z} className="flex items-center justify-between">
                <span>{ZONE_LABEL[z]}</span>
                <Badge tone="green">{zoneCounts[z]} blocks</Badge>
              </li>
            ))}
          </ul>
        </SectionCard>

        <SectionCard title="MCU dependency summary" description="What connects into the ESP32.">
          <ul className="space-y-1 text-xs text-slate-600">
            {mcuInputs.map((d, i) => (
              <li key={i} className="flex items-start gap-2">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-greenhouse-400" />
                {d}
              </li>
            ))}
          </ul>
        </SectionCard>
      </div>
    </div>
  );
}
