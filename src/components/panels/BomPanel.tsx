import { useState } from "react";
import { Plus, Trash2, Download } from "lucide-react";
import { useProjectStore } from "@/store/useProjectStore";
import { exportBomCsv, downloadTextFile } from "@/lib/export";
import { Button, PanelHeader, SectionCard, Select, Th, TextInput } from "@/components/ui";
import { RISK_OPTIONS } from "@/components/options";

export function BomPanel() {
  const project = useProjectStore((s) => s.project);
  const updateComponent = useProjectStore((s) => s.updateComponent);
  const addComponent = useProjectStore((s) => s.addComponent);
  const removeComponent = useProjectStore((s) => s.removeComponent);
  const [filter, setFilter] = useState<"all" | "required" | "optional">("all");

  const rows = project.bom.filter((b) => (filter === "all" ? true : filter === "required" ? b.required : !b.required));

  return (
    <div>
      <PanelHeader
        title="BOM"
        description="Draft bill of materials. Candidate + alternative parts for expert review."
        actions={
          <div className="flex gap-2">
            <Button onClick={() => downloadTextFile("bloomii-bom.csv", exportBomCsv(project), "text/csv")}>
              <Download size={14} /> Export CSV
            </Button>
            <Button variant="primary" onClick={addComponent}>
              <Plus size={14} /> Add item
            </Button>
          </div>
        }
      />
      <SectionCard>
        <div className="mb-3">
          <Select
            value={filter}
            onChange={(v) => setFilter(v as never)}
            className="w-auto"
            options={[
              { value: "all", label: "All items" },
              { value: "required", label: "Required only" },
              { value: "optional", label: "Optional only" },
            ]}
          />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[960px] border-collapse text-sm">
            <thead>
              <tr className="border-b border-greenhouse-100">
                <Th>Ref</Th>
                <Th>Category</Th>
                <Th>Candidate part</Th>
                <Th>Alternative</Th>
                <Th>Qty</Th>
                <Th>Req</Th>
                <Th>Risk</Th>
                <Th> </Th>
              </tr>
            </thead>
            <tbody>
              {rows.map((b) => (
                <tr key={b.id} className="border-b border-greenhouse-50 align-top">
                  <td className="w-20 py-2 pr-3">
                    <TextInput value={b.reference} onChange={(e) => updateComponent(b.id, { reference: e.target.value })} />
                  </td>
                  <td className="py-2 pr-3">
                    <TextInput value={b.category} onChange={(e) => updateComponent(b.id, { category: e.target.value })} />
                  </td>
                  <td className="py-2 pr-3">
                    <TextInput value={b.candidatePart} onChange={(e) => updateComponent(b.id, { candidatePart: e.target.value })} />
                  </td>
                  <td className="py-2 pr-3">
                    <TextInput value={b.alternativePart ?? ""} onChange={(e) => updateComponent(b.id, { alternativePart: e.target.value })} />
                  </td>
                  <td className="w-16 py-2 pr-3">
                    <TextInput type="number" min={0} value={b.quantity} onChange={(e) => updateComponent(b.id, { quantity: Number(e.target.value) })} />
                  </td>
                  <td className="py-2 pr-3 text-center">
                    <input type="checkbox" checked={b.required} onChange={(e) => updateComponent(b.id, { required: e.target.checked })} className="h-4 w-4 accent-greenhouse-600" />
                  </td>
                  <td className="py-2 pr-3">
                    <Select value={b.risk} options={RISK_OPTIONS} onChange={(v) => updateComponent(b.id, { risk: v as never })} />
                  </td>
                  <td className="py-2">
                    <button onClick={() => removeComponent(b.id)} className="rounded-md p-1.5 text-red-500 hover:bg-red-50" title="Remove">
                      <Trash2 size={15} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>
    </div>
  );
}
