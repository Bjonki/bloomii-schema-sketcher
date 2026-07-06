import { useState } from "react";
import { Plus, Trash2, Pencil } from "lucide-react";
import { useProjectStore } from "@/store/useProjectStore";
import { Badge, Button, PanelHeader, SectionCard, Select, Th } from "@/components/ui";
import {
  CATEGORY_OPTIONS,
  PRIORITY_OPTIONS,
  RISK_OPTIONS,
  RISK_TONE,
  STATUS_OPTIONS,
  STATUS_TONE,
  ZONE_OPTIONS,
} from "@/components/options";

export function BlocksPanel() {
  const project = useProjectStore((s) => s.project);
  const addBlock = useProjectStore((s) => s.addBlock);
  const updateBlock = useProjectStore((s) => s.updateBlock);
  const removeBlock = useProjectStore((s) => s.removeBlock);
  const selectBlock = useProjectStore((s) => s.selectBlock);

  const [zoneFilter, setZoneFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [riskFilter, setRiskFilter] = useState("all");

  const blocks = project.blocks.filter(
    (b) =>
      (zoneFilter === "all" || b.zone === zoneFilter) &&
      (statusFilter === "all" || b.status === statusFilter) &&
      (riskFilter === "all" || b.riskLevel === riskFilter),
  );

  const allOpt = (label: string) => [{ value: "all", label }];

  return (
    <div>
      <PanelHeader
        title="Blocks"
        description="Every functional block. Excluded blocks stay in this list but not on the canvas."
        actions={
          <Button variant="primary" onClick={addBlock}>
            <Plus size={14} /> Add block
          </Button>
        }
      />
      <SectionCard>
        <div className="mb-3 flex flex-wrap gap-2">
          <Select value={zoneFilter} onChange={setZoneFilter} className="w-auto" options={[...allOpt("All zones"), ...ZONE_OPTIONS]} />
          <Select value={statusFilter} onChange={setStatusFilter} className="w-auto" options={[...allOpt("All statuses"), ...STATUS_OPTIONS]} />
          <Select value={riskFilter} onChange={setRiskFilter} className="w-auto" options={[...allOpt("All risks"), ...RISK_OPTIONS]} />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[840px] border-collapse text-sm">
            <thead>
              <tr className="border-b border-greenhouse-100">
                <Th>Name</Th>
                <Th>Category</Th>
                <Th>Zone</Th>
                <Th>Status</Th>
                <Th>Priority</Th>
                <Th>Risk</Th>
                <Th> </Th>
              </tr>
            </thead>
            <tbody>
              {blocks.map((b) => (
                <tr key={b.id} className={`border-b border-greenhouse-50 align-top ${b.status === "excluded" ? "opacity-50" : ""}`}>
                  <td className="py-2 pr-3">
                    <div className="flex items-center gap-2">
                      <button onClick={() => selectBlock(b.id)} className="rounded p-1 text-slate-400 hover:bg-greenhouse-50 hover:text-greenhouse-700" title="Inspect">
                        <Pencil size={13} />
                      </button>
                      <span className="font-medium text-slate-700">{b.name}</span>
                    </div>
                  </td>
                  <td className="py-2 pr-3">
                    <Select value={b.category} options={CATEGORY_OPTIONS} onChange={(v) => updateBlock(b.id, { category: v as never })} />
                  </td>
                  <td className="py-2 pr-3">
                    <Select value={b.zone} options={ZONE_OPTIONS} onChange={(v) => updateBlock(b.id, { zone: v as never })} />
                  </td>
                  <td className="py-2 pr-3">
                    <Select value={b.status} options={STATUS_OPTIONS} onChange={(v) => updateBlock(b.id, { status: v as never })} />
                  </td>
                  <td className="py-2 pr-3">
                    <Select value={b.priority} options={PRIORITY_OPTIONS} onChange={(v) => updateBlock(b.id, { priority: v as never })} />
                  </td>
                  <td className="py-2 pr-3">
                    <Badge tone={RISK_TONE[b.riskLevel]}>{b.riskLevel}</Badge>
                  </td>
                  <td className="py-2">
                    <button onClick={() => removeBlock(b.id)} className="rounded-md p-1.5 text-red-500 hover:bg-red-50" title="Remove">
                      <Trash2 size={15} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {STATUS_OPTIONS.map((s) => (
            <Badge key={s.value} tone={STATUS_TONE[s.value]}>
              {s.label}: {project.blocks.filter((b) => b.status === s.value).length}
            </Badge>
          ))}
        </div>
      </SectionCard>
    </div>
  );
}
